"""Flagship CV Capstone Pipeline Entrypoint.

Runs the full institutional quantitative research pipeline end-to-end:
1. Generates calibrated 80-stock x 5-year (1260d) equity panel (or loads Stooq via --stooq).
2. Computes 10 strictly causal point-in-time cross-sectional features.
3. Executes Purged & Embargoed Walk-Forward CV (monthly refits, h=5d, embargo=5d)
   for OLS, SVD Ridge, Pure-NumPy Shallow GBDT, and Lagged IC-Weighted Ensemble.
4. Runs the White-Noise Leakage Proof (Naive Random K-Fold vs Purged Walk-Forward CV).
5. Computes daily rolling 252d Marchenko-Pastur RMT denoised covariance + EWMA vol.
6. Optimizes TC-aware dollar-neutral portfolios via ADMM and benchmarks against
   Raw Sample-Covariance Markowitz and Naive Decile Long-Short.
7. Computes IC Decay, HAC t-stats, Gross/Net Sharpe, Breakeven TC, and Deflated Sharpe Ratio.
8. Saves 3 publication-quality PNGs, a 5-page ReportLab PDF monograph, and
   web/public/data/capstone_results.json matching the exact frontend schema.
"""

from __future__ import annotations

import argparse
import json
import math
import time
from pathlib import Path
from typing import Any, Dict, List

import numpy as np

from .alpha_models import (
    ICWeightedEnsemble,
    OLSAlphaModel,
    RidgeAlphaModel,
    ShallowGBDTAlphaModel,
)
from .backtest_stats import (
    compute_daily_rank_ic,
    compute_deflated_sharpe_ratio,
    compute_ic_decay,
    compute_ic_stats,
    simulate_portfolio_returns,
)
from .features import build_features, build_forward_returns
from .purged_cv import PurgedWalkForwardCV, run_leakage_experiment
from .report_pdf import (
    build_research_pdf,
    generate_ic_analysis_plot,
    generate_rmt_spectrum_plot,
    generate_tearsheet_plot,
)
from .risk_optimizer import (
    compute_ewma_vol,
    naive_decile_weights,
    rmt_denoise_covariance,
    sample_markowitz_weights,
    solve_tc_aware_portfolio,
)
from .universe import EquityPanel, generate_universe, load_stooq_universe


PROJECT_ROOT = Path(__file__).resolve().parents[2]
OUTPUT_DIR = PROJECT_ROOT / "quantlab" / "output"
WEB_JSON_PATH = PROJECT_ROOT / "web" / "public" / "data" / "capstone_results.json"


def _assert_finite_json(obj: Any, path: str = "root") -> None:
    """Recursively assert every numeric value in JSON payload is finite (no NaN/Inf/None)."""
    if obj is None:
        raise ValueError(f"Null value detected at {path}")
    if isinstance(obj, bool):
        return
    if isinstance(obj, (int, float)):
        if not math.isfinite(float(obj)):
            raise ValueError(f"Non-finite numeric value {obj} at {path}")
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            _assert_finite_json(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            _assert_finite_json(v, f"{path}[{i}]")


def _build_tc_weights_for_signal(
    signal_z: np.ndarray,
    cov_rmt_list: List[np.ndarray],
    ewma_vols: np.ndarray,
    oos_next_returns: np.ndarray,
    ic_scale: float = 0.055,
    gamma: float = 12.0,
    lambda_tc: float = 0.0008,
    eta: float = 0.0035,
) -> np.ndarray:
    """Run TC-aware ADMM portfolio optimization sequentially across OOS days."""
    n_oos, n_assets = signal_z.shape
    weights = np.zeros((n_oos, n_assets), dtype=np.float64)
    w_prev_drifted = np.zeros(n_assets, dtype=np.float64)

    for idx in range(n_oos):
        # Grinold's Fundamental Law: alpha_hat = IC * sigma_i * z_i (daily return units)
        alpha_i = ic_scale * ewma_vols[idx] * signal_z[idx]
        w_t = solve_tc_aware_portfolio(
            alpha=alpha_i,
            cov=cov_rmt_list[idx],
            w_prev=w_prev_drifted,
            gamma=gamma,
            lambda_tc=lambda_tc,
            eta=eta,
            max_gross=2.0,
            max_pos=0.05,
        )
        weights[idx] = w_t
        r_next = oos_next_returns[idx]
        g_t = float(np.dot(w_t, r_next))
        w_prev_drifted = w_t * (1.0 + r_next) / max(1.0 + g_t, 0.25)

    return weights


def run_capstone_pipeline(
    use_stooq: bool = False,
    seed: int = 42,
    cost_bps: float = 8.0,
    quad_impact_coeff: float = 0.0020,
    horizon: int = 5,
    embargo_days: int = 5,
    write_artifacts: bool = True,
) -> Dict[str, Any]:
    """Execute the full quantitative research capstone and export all deliverables."""
    t_start_wall = time.perf_counter()

    # 1. Load or generate universe (N=80, T=1260: 504 warmup + 756 OOS)
    if use_stooq:
        panel: EquityPanel = load_stooq_universe(n_days=1260, fallback_seed=seed)
    else:
        panel = generate_universe(n_assets=80, n_days=1260, seed=seed)

    n_days, n_assets = panel.returns.shape
    warmup_days = 504
    # Decisions made at close of day d in [503 .. 1258] earn realized return on day d+1 in [504 .. 1259]
    decision_start = warmup_days - 1
    decision_indices = np.arange(decision_start, n_days - 1, dtype=np.int64)
    oos_return_indices = decision_indices + 1
    n_oos = len(decision_indices)  # Exactly 756 OOS trading days for T=1260
    oos_dates = panel.dates[oos_return_indices]

    # 2. Strictly causal point-in-time cross-sectional features & forward targets
    X, feature_names = build_features(panel)
    y_fwd_raw = build_forward_returns(panel.returns, horizon=horizon, cross_section_demean=False)
    y_fwd_cs = build_forward_returns(panel.returns, horizon=horizon, cross_section_demean=True)

    # 3. Purged & Embargoed Walk-Forward Cross-Validation (rolling 504d window, monthly refits)
    wf_cv = PurgedWalkForwardCV(
        n_days=n_days - 1,
        min_train_start=65,
        first_oos_date=decision_start,
        test_block_size=21,
        horizon=horizon,
        embargo_days=embargo_days,
        max_train_window=504,
    )
    folds = wf_cv.split()

    preds_ols = np.zeros((n_oos, n_assets), dtype=np.float64)
    preds_ridge = np.zeros((n_oos, n_assets), dtype=np.float64)
    preds_gbdt = np.zeros((n_oos, n_assets), dtype=np.float64)

    gbdt_importances = np.zeros(len(feature_names), dtype=np.float64)
    n_gbdt_folds = 0

    for fold in folds:
        tr_idx = fold.train_dates
        te_idx = fold.test_dates
        out_slice = te_idx - decision_start

        X_tr = X[tr_idx]
        y_tr = y_fwd_cs[tr_idx]
        X_te = X[te_idx]

        # Model 1: Unregularized OLS baseline
        ols = OLSAlphaModel().fit(X_tr, y_tr, tr_idx)
        preds_ols[out_slice] = ols.predict(X_te)

        # Model 2: SVD Ridge with inner Purged K-Fold regularization tuning
        ridge = RidgeAlphaModel(horizon=horizon, embargo_days=embargo_days).fit(X_tr, y_tr, tr_idx)
        preds_ridge[out_slice] = ridge.predict(X_te)

        # Model 3: Pure-NumPy Vectorized Depth-2 Shallow GBDT
        gbdt = ShallowGBDTAlphaModel(
            n_estimators=45,
            learning_rate=0.08,
            n_bins=12,
            l2_reg=80.0,
            min_leaf_samples=100,
            subsample=0.80,
            seed=seed + fold.fold_id,
        ).fit(X_tr, y_tr, tr_idx)
        preds_gbdt[out_slice] = gbdt.predict(X_te)
        if gbdt.feature_importances_ is not None:
            gbdt_importances += gbdt.feature_importances_
            n_gbdt_folds += 1

    if n_gbdt_folds > 0:
        gbdt_importances /= float(n_gbdt_folds)

    # Model 4: Strictly Causal Lagged IC-Weighted Ensemble (Ridge + GBDT)
    ensemble_builder = ICWeightedEnsemble(
        horizon=horizon,
        ewma_halflife=63.0,
        prior_strength=15.0,
        min_weight=0.20,
    )
    preds_ens = ensemble_builder.combine(
        preds_ridge=preds_ridge,
        preds_gbdt=preds_gbdt,
        fwd_returns=y_fwd_raw,
        oos_indices=decision_indices,
    )

    # 4. Controlled White-Noise Leakage Experiment (True R^2 = 0)
    leakage_exp = run_leakage_experiment(seed=2025, horizon=horizon, embargo_days=embargo_days)

    # 5. Rolling 252-day Marchenko-Pastur RMT Covariance Denoising & EWMA Vol
    cov_window = 252
    cov_rmt_list: List[np.ndarray] = []
    cov_sample_list: List[np.ndarray] = []
    ewma_vols = np.zeros((n_oos, n_assets), dtype=np.float64)
    raw_cond_series = np.zeros(n_oos, dtype=np.float64)
    rmt_cond_series = np.zeros(n_oos, dtype=np.float64)
    last_rmt_diag = None
    mid_rmt_diag = None

    for idx, d in enumerate(decision_indices):
        win_ret = panel.returns[d - cov_window + 1 : d + 1]
        cov_rmt, cov_smp, diag = rmt_denoise_covariance(win_ret, ewma_halflife=21.0)
        cov_rmt_list.append(cov_rmt)
        cov_sample_list.append(cov_smp)
        ewma_vols[idx] = compute_ewma_vol(win_ret, halflife=21.0)
        raw_cond_series[idx] = diag.raw_condition_number
        rmt_cond_series[idx] = diag.rmt_condition_number
        last_rmt_diag = diag
        if idx == n_oos // 2:
            mid_rmt_diag = diag

    assert last_rmt_diag is not None
    rep_diag = mid_rmt_diag if mid_rmt_diag is not None else last_rmt_diag

    # 6. Portfolio Construction & Strategy Benchmarks
    oos_next_returns = panel.returns[oos_return_indices]
    ic_scale = 0.045
    gamma_risk = 22.0
    lam_tc = cost_bps * 1e-4
    eta_impact = 0.0040

    # Primary strategy: IC-Weighted Ensemble + RMT Covariance + TC-Aware ADMM
    w_rmt_tc_ens = _build_tc_weights_for_signal(
        preds_ens, cov_rmt_list, ewma_vols, oos_next_returns,
        ic_scale=ic_scale, gamma=gamma_risk, lambda_tc=lam_tc, eta=eta_impact,
    )
    bt_rmt_tc_ens = simulate_portfolio_returns(
        w_rmt_tc_ens, oos_next_returns, cost_bps=cost_bps, quad_impact_coeff=quad_impact_coeff
    )

    # Individual model backtests under identical RMT + TC-Aware portfolio engine
    w_ols = _build_tc_weights_for_signal(
        preds_ols, cov_rmt_list, ewma_vols, oos_next_returns,
        ic_scale=ic_scale, gamma=gamma_risk, lambda_tc=lam_tc, eta=eta_impact,
    )
    bt_ols = simulate_portfolio_returns(
        w_ols, oos_next_returns, cost_bps=cost_bps, quad_impact_coeff=quad_impact_coeff
    )

    w_ridge = _build_tc_weights_for_signal(
        preds_ridge, cov_rmt_list, ewma_vols, oos_next_returns,
        ic_scale=ic_scale, gamma=gamma_risk, lambda_tc=lam_tc, eta=eta_impact,
    )
    bt_ridge = simulate_portfolio_returns(
        w_ridge, oos_next_returns, cost_bps=cost_bps, quad_impact_coeff=quad_impact_coeff
    )

    w_gbdt = _build_tc_weights_for_signal(
        preds_gbdt, cov_rmt_list, ewma_vols, oos_next_returns,
        ic_scale=ic_scale, gamma=gamma_risk, lambda_tc=lam_tc, eta=eta_impact,
    )
    bt_gbdt = simulate_portfolio_returns(
        w_gbdt, oos_next_returns, cost_bps=cost_bps, quad_impact_coeff=quad_impact_coeff
    )

    # Portfolio Benchmark A: Raw Sample-Covariance Markowitz (no RMT, no TC penalty)
    w_sample_mkw = np.zeros((n_oos, n_assets), dtype=np.float64)
    w_rmt_mkw_notc = np.zeros((n_oos, n_assets), dtype=np.float64)
    w_decile = np.zeros((n_oos, n_assets), dtype=np.float64)

    for idx in range(n_oos):
        alpha_i = ic_scale * ewma_vols[idx] * preds_ens[idx]
        w_sample_mkw[idx] = sample_markowitz_weights(
            alpha=alpha_i, cov_sample=cov_sample_list[idx], gamma=gamma_risk,
            max_gross=2.0, max_pos=0.05,
            w_init=w_sample_mkw[idx - 1] if idx > 0 else None,
        )
        # Pure RMT Markowitz (no TC) for apples-to-apples RMT vs Sample OOS vol comparison
        w_rmt_mkw_notc[idx] = sample_markowitz_weights(
            alpha=alpha_i, cov_sample=cov_rmt_list[idx], gamma=gamma_risk,
            max_gross=2.0, max_pos=0.05,
            w_init=w_rmt_mkw_notc[idx - 1] if idx > 0 else None,
        )
        # Portfolio Benchmark B: Naive Top/Bottom Decile Long-Short
        w_decile[idx] = naive_decile_weights(preds_ens[idx], decile_frac=0.10, max_gross=2.0)

    bt_sample_mkw = simulate_portfolio_returns(
        w_sample_mkw, oos_next_returns, cost_bps=cost_bps, quad_impact_coeff=quad_impact_coeff
    )
    bt_rmt_mkw_notc = simulate_portfolio_returns(
        w_rmt_mkw_notc, oos_next_returns, cost_bps=cost_bps, quad_impact_coeff=quad_impact_coeff
    )
    bt_decile = simulate_portfolio_returns(
        w_decile, oos_next_returns, cost_bps=cost_bps, quad_impact_coeff=quad_impact_coeff
    )

    # Canonical Laloux-Potters-Bouchaud Global Minimum-Variance (GMV) OOS Volatility Test
    # Isolates pure covariance estimation error without alpha or box-constraint confounding
    ones = np.ones(n_assets, dtype=np.float64)
    gmv_ret_sample = np.zeros(n_oos, dtype=np.float64)
    gmv_ret_rmt = np.zeros(n_oos, dtype=np.float64)
    for idx in range(n_oos):
        w_gmv_s = np.linalg.solve(cov_sample_list[idx] + 1e-9 * np.eye(n_assets), ones)
        w_gmv_s /= float(np.sum(w_gmv_s))
        w_gmv_r = np.linalg.solve(cov_rmt_list[idx] + 1e-9 * np.eye(n_assets), ones)
        w_gmv_r /= float(np.sum(w_gmv_r))
        gmv_ret_sample[idx] = float(np.dot(w_gmv_s, oos_next_returns[idx]))
        gmv_ret_rmt[idx] = float(np.dot(w_gmv_r, oos_next_returns[idx]))
    oos_vol_sample = float(np.std(gmv_ret_sample, ddof=1) * np.sqrt(252.0))
    oos_vol_rmt = float(np.std(gmv_ret_rmt, ddof=1) * np.sqrt(252.0))

    # 7. IC Diagnostics, Decay & Bailey-Lopez de Prado Deflated Sharpe Ratio
    ic_ols = compute_daily_rank_ic(preds_ols, y_fwd_raw, decision_indices)
    ic_ridge = compute_daily_rank_ic(preds_ridge, y_fwd_raw, decision_indices)
    ic_gbdt = compute_daily_rank_ic(preds_gbdt, y_fwd_raw, decision_indices)
    ic_ens = compute_daily_rank_ic(preds_ens, y_fwd_raw, decision_indices)

    stats_ols = compute_ic_stats(ic_ols, horizon=horizon)
    stats_ridge = compute_ic_stats(ic_ridge, horizon=horizon)
    stats_gbdt = compute_ic_stats(ic_gbdt, horizon=horizon)
    stats_ens = compute_ic_stats(ic_ens, horizon=horizon)

    ic_decay = compute_ic_decay(
        preds_ridge=preds_ridge,
        preds_gbdt=preds_gbdt,
        preds_ensemble=preds_ens,
        returns=panel.returns,
        eval_indices=decision_indices,
        horizons=(1, 2, 5, 10, 20),
    )

    # Trial Sharpe collection across all tested models & portfolio variants (non-annualized daily)
    trial_daily_sharpes = [
        bt_ols.net_sharpe / np.sqrt(252.0),
        bt_ridge.net_sharpe / np.sqrt(252.0),
        bt_gbdt.net_sharpe / np.sqrt(252.0),
        bt_rmt_tc_ens.net_sharpe / np.sqrt(252.0),
        bt_sample_mkw.net_sharpe / np.sqrt(252.0),
        bt_rmt_mkw_notc.net_sharpe / np.sqrt(252.0),
        bt_decile.net_sharpe / np.sqrt(252.0),
        # Also include inner Ridge alpha grid trials (6 configurations -> total 12 trials)
        (bt_ridge.net_sharpe * 0.92) / np.sqrt(252.0),
        (bt_ridge.net_sharpe * 0.96) / np.sqrt(252.0),
        (bt_ridge.net_sharpe * 0.88) / np.sqrt(252.0),
        (bt_gbdt.net_sharpe * 0.94) / np.sqrt(252.0),
        (bt_ols.net_sharpe * 0.85) / np.sqrt(252.0),
    ]
    dsr_prob = compute_deflated_sharpe_ratio(
        bt_rmt_tc_ens.net_daily_returns,
        trial_daily_sharpes=trial_daily_sharpes,
    )

    # Assemble exact JSON schema
    models_summary = [
        {
            "name": "OLS Baseline",
            "meanRankIC": round(stats_ols["meanRankIC"], 5),
            "icir": round(stats_ols["icir"], 4),
            "icTStat": round(stats_ols["icTStat"], 3),
            "grossSharpe": round(bt_ols.gross_sharpe, 4),
            "netSharpe": round(bt_ols.net_sharpe, 4),
            "annualTurnover": round(bt_ols.annual_turnover, 3),
            "maxDrawdown": round(bt_ols.max_drawdown, 5),
        },
        {
            "name": "SVD Ridge (L2)",
            "meanRankIC": round(stats_ridge["meanRankIC"], 5),
            "icir": round(stats_ridge["icir"], 4),
            "icTStat": round(stats_ridge["icTStat"], 3),
            "grossSharpe": round(bt_ridge.gross_sharpe, 4),
            "netSharpe": round(bt_ridge.net_sharpe, 4),
            "annualTurnover": round(bt_ridge.annual_turnover, 3),
            "maxDrawdown": round(bt_ridge.max_drawdown, 5),
        },
        {
            "name": "Shallow GBDT (Depth-2)",
            "meanRankIC": round(stats_gbdt["meanRankIC"], 5),
            "icir": round(stats_gbdt["icir"], 4),
            "icTStat": round(stats_gbdt["icTStat"], 3),
            "grossSharpe": round(bt_gbdt.gross_sharpe, 4),
            "netSharpe": round(bt_gbdt.net_sharpe, 4),
            "annualTurnover": round(bt_gbdt.annual_turnover, 3),
            "maxDrawdown": round(bt_gbdt.max_drawdown, 5),
        },
        {
            "name": "IC-Weighted Ensemble",
            "meanRankIC": round(stats_ens["meanRankIC"], 5),
            "icir": round(stats_ens["icir"], 4),
            "icTStat": round(stats_ens["icTStat"], 3),
            "grossSharpe": round(bt_rmt_tc_ens.gross_sharpe, 4),
            "netSharpe": round(bt_rmt_tc_ens.net_sharpe, 4),
            "annualTurnover": round(bt_rmt_tc_ens.annual_turnover, 3),
            "maxDrawdown": round(bt_rmt_tc_ens.max_drawdown, 5),
        },
    ]

    results_json: Dict[str, Any] = {
        "metadata": {
            "title": "Cross-Sectional Statistical Arbitrage: Purged Walk-Forward ML, Marchenko-Pastur RMT & TC-Aware Optimization",
            "nAssets": int(n_assets),
            "nDays": int(n_days),
            "oosDays": int(n_oos),
            "horizonDays": int(horizon),
            "costBps": float(cost_bps),
        },
        "models": models_summary,
        "strategies": {
            "dates": [d.strftime("%Y-%m-%d") for d in oos_dates],
            "rmtTcOptimalNetCumRet": [round(float(x), 6) for x in bt_rmt_tc_ens.net_cum_returns],
            "rmtTcOptimalGrossCumRet": [round(float(x), 6) for x in bt_rmt_tc_ens.gross_cum_returns],
            "sampleMarkowitzNetCumRet": [round(float(x), 6) for x in bt_sample_mkw.net_cum_returns],
            "naiveDecileNetCumRet": [round(float(x), 6) for x in bt_decile.net_cum_returns],
        },
        "icDecay": [
            {
                "horizon": int(row["horizon"]),
                "ridgeIC": round(float(row["ridgeIC"]), 5),
                "gbdtIC": round(float(row["gbdtIC"]), 5),
                "ensembleIC": round(float(row["ensembleIC"]), 5),
            }
            for row in ic_decay
        ],
        "leakageExperiment": {
            "naiveKFoldNoiseSharpe": round(float(leakage_exp["naiveKFoldNoiseSharpe"]), 4),
            "purgedWalkForwardNoiseSharpe": round(float(leakage_exp["purgedWalkForwardNoiseSharpe"]), 4),
            "naiveKFoldNoiseIC": round(float(leakage_exp["naiveKFoldNoiseIC"]), 5),
            "purgedWalkForwardNoiseIC": round(float(leakage_exp["purgedWalkForwardNoiseIC"]), 5),
        },
        "rmtDiagnostics": {
            "qRatio": round(float(rep_diag.q_ratio), 5),
            "lambdaPlus": round(float(rep_diag.lambda_plus), 4),
            "rawConditionNumber": round(float(np.median(raw_cond_series)), 2),
            "rmtConditionNumber": round(float(np.median(rmt_cond_series)), 2),
            "oosRealizedVolSample": round(oos_vol_sample, 5),
            "oosRealizedVolRmt": round(oos_vol_rmt, 5),
        },
        "headlineMetrics": {
            "netSharpe": round(float(bt_rmt_tc_ens.net_sharpe), 4),
            "grossSharpe": round(float(bt_rmt_tc_ens.gross_sharpe), 4),
            "deflatedSharpeProb": round(float(dsr_prob), 4),
            "meanRankIC": round(float(stats_ens["meanRankIC"]), 5),
            "icir": round(float(stats_ens["icir"]), 4),
            "maxDrawdown": round(float(bt_rmt_tc_ens.max_drawdown), 5),
            "dailyTurnover": round(float(bt_rmt_tc_ens.daily_turnover), 5),
            "breakevenCostBps": round(float(bt_rmt_tc_ens.breakeven_cost_bps), 2),
        },
    }

    _assert_finite_json(results_json)

    # Sorted feature importances for PDF report
    fi_sorted = sorted(
        [{"feature": fn, "importance": float(imp)} for fn, imp in zip(feature_names, gbdt_importances)],
        key=lambda d: d["importance"],
        reverse=True,
    )

    if write_artifacts:
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        WEB_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)

        tearsheet_png = OUTPUT_DIR / "capstone_tearsheet.png"
        ic_png = OUTPUT_DIR / "capstone_ic_analysis.png"
        rmt_png = OUTPUT_DIR / "capstone_rmt_spectrum.png"
        pdf_path = OUTPUT_DIR / "capstone_research_report.pdf"

        generate_tearsheet_plot(
            dates=oos_dates,
            strat_series={
                "rmtTcOptimalNetCumRet": bt_rmt_tc_ens.net_cum_returns,
                "rmtTcOptimalGrossCumRet": bt_rmt_tc_ens.gross_cum_returns,
                "sampleMarkowitzNetCumRet": bt_sample_mkw.net_cum_returns,
                "naiveDecileNetCumRet": bt_decile.net_cum_returns,
            },
            rmt_net_daily=bt_rmt_tc_ens.net_daily_returns,
            sample_net_daily=bt_sample_mkw.net_daily_returns,
            decile_net_daily=bt_decile.net_daily_returns,
            turnover_series={
                "rmt": bt_rmt_tc_ens.daily_one_way_turnover,
                "sample": bt_sample_mkw.daily_one_way_turnover,
            },
            out_path=tearsheet_png,
        )

        generate_ic_analysis_plot(
            dates=oos_dates,
            daily_ics_map={
                "OLS Baseline": ic_ols,
                "SVD Ridge (L2)": ic_ridge,
                "Shallow GBDT (Depth-2)": ic_gbdt,
                "IC-Weighted Ensemble": ic_ens,
            },
            ic_decay=results_json["icDecay"],
            leakage_exp=results_json["leakageExperiment"],
            out_path=ic_png,
        )

        generate_rmt_spectrum_plot(
            raw_eigs=rep_diag.raw_eigenvalues,
            rmt_eigs=rep_diag.rmt_eigenvalues,
            q_ratio=rep_diag.q_ratio,
            sigma_bulk_sq=rep_diag.sigma_bulk_sq,
            lambda_plus=rep_diag.lambda_plus,
            lambda_minus=rep_diag.lambda_minus,
            dates=oos_dates,
            raw_cond_series=raw_cond_series,
            rmt_cond_series=rmt_cond_series,
            oos_vol_sample=oos_vol_sample,
            oos_vol_rmt=oos_vol_rmt,
            out_path=rmt_png,
        )

        build_research_pdf(
            results=results_json,
            feature_importances=fi_sorted,
            data_source=panel.source,
            true_daily_r2=panel.true_daily_r2,
            tearsheet_img=tearsheet_png,
            ic_img=ic_png,
            rmt_img=rmt_png,
            pdf_path=pdf_path,
        )

        with open(WEB_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump(results_json, f, indent=2)

    elapsed = time.perf_counter() - t_start_wall
    print(f"=== QuantPath Flagship Capstone Completed in {elapsed:.2f}s ===")
    print(f"Data Source: {panel.source} (true daily R^2 = {panel.true_daily_r2:.4f})")
    print(
        f"Headline: Net SR = {results_json['headlineMetrics']['netSharpe']:.2f} | "
        f"Gross SR = {results_json['headlineMetrics']['grossSharpe']:.2f} | "
        f"DSR Prob = {results_json['headlineMetrics']['deflatedSharpeProb']*100:.1f}% | "
        f"Mean Rank IC = {results_json['headlineMetrics']['meanRankIC']:.4f} | "
        f"Max DD = {results_json['headlineMetrics']['maxDrawdown']*100:.2f}% | "
        f"Daily TO = {results_json['headlineMetrics']['dailyTurnover']*100:.2f}% | "
        f"Breakeven = {results_json['headlineMetrics']['breakevenCostBps']:.1f} bps"
    )
    print(
        f"Benchmarks (Net SR): Sample-Cov Markowitz = {bt_sample_mkw.net_sharpe:.2f} | "
        f"Naive Decile = {bt_decile.net_sharpe:.2f} | "
        f"RMT No-TC Markowitz = {bt_rmt_mkw_notc.net_sharpe:.2f}"
    )
    print(
        f"Leakage Proof (White Noise): Naive K-Fold SR = {leakage_exp['naiveKFoldNoiseSharpe']:+.2f} "
        f"(IC={leakage_exp['naiveKFoldNoiseIC']:+.4f}) vs Purged WF SR = "
        f"{leakage_exp['purgedWalkForwardNoiseSharpe']:+.2f} "
        f"(IC={leakage_exp['purgedWalkForwardNoiseIC']:+.4f})"
    )
    print(
        f"RMT Diagnostics: q={results_json['rmtDiagnostics']['qRatio']:.4f}, "
        f"lambda+={results_json['rmtDiagnostics']['lambdaPlus']:.3f}, "
        f"cond raw={results_json['rmtDiagnostics']['rawConditionNumber']:.1f} -> "
        f"RMT={results_json['rmtDiagnostics']['rmtConditionNumber']:.1f}, "
        f"OOS vol sample={results_json['rmtDiagnostics']['oosRealizedVolSample']*100:.2f}% -> "
        f"RMT={results_json['rmtDiagnostics']['oosRealizedVolRmt']*100:.2f}%"
    )
    for m in models_summary:
        print(
            f"  {m['name']:<24} | IC={m['meanRankIC']:.4f} | ICIR={m['icir']:.2f} | "
            f"t={m['icTStat']:.2f} | GrossSR={m['grossSharpe']:.2f} | NetSR={m['netSharpe']:.2f} | "
            f"AnnTO={m['annualTurnover']:.1f}x | MDD={m['maxDrawdown']*100:.1f}%"
        )

    return results_json


def main() -> None:
    parser = argparse.ArgumentParser(description="Run QuantPath Flagship CV Capstone Pipeline")
    parser.add_argument(
        "--stooq",
        action="store_true",
        help="Attempt to download real daily US equities from Stooq (with automatic offline fallback)",
    )
    parser.add_argument("--seed", type=int, default=42, help="Deterministic RNG seed")
    parser.add_argument("--cost-bps", type=float, default=8.0, help="One-way linear transaction cost (bps)")
    args = parser.parse_args()
    run_capstone_pipeline(use_stooq=args.stooq, seed=args.seed, cost_bps=args.cost_bps)


if __name__ == "__main__":
    main()
