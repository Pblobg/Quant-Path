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
    compute_deflated_sharpe_diagnostics,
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

    gbdt_cfg = {
        "n_estimators": 45,
        "learning_rate": 0.08,
        "n_bins": 12,
        "l2_reg": 80.0,
        "min_leaf_samples": 100,
        "subsample": 0.80,
    }
    ridge_template = RidgeAlphaModel(horizon=horizon, embargo_days=embargo_days)
    ridge_alpha_counts: Dict[str, int] = {}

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

        # Model 2: SVD Ridge with inner Purged K-Fold regularization tuning (MSE)
        ridge = RidgeAlphaModel(horizon=horizon, embargo_days=embargo_days).fit(X_tr, y_tr, tr_idx)
        preds_ridge[out_slice] = ridge.predict(X_te)
        a_key = str(int(ridge.best_alpha_)) if float(ridge.best_alpha_).is_integer() else str(ridge.best_alpha_)
        ridge_alpha_counts[a_key] = ridge_alpha_counts.get(a_key, 0) + 1

        # Model 3: Pure-NumPy Vectorized Depth-2 Shallow GBDT
        gbdt = ShallowGBDTAlphaModel(
            n_estimators=int(gbdt_cfg["n_estimators"]),
            learning_rate=float(gbdt_cfg["learning_rate"]),
            n_bins=int(gbdt_cfg["n_bins"]),
            l2_reg=float(gbdt_cfg["l2_reg"]),
            min_leaf_samples=int(gbdt_cfg["min_leaf_samples"]),
            subsample=float(gbdt_cfg["subsample"]),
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

    # 4. Controlled White-Noise Leakage Experiment (True R^2 = 0, strictly inside-fold scaling)
    leakage_exp = run_leakage_experiment(
        seed=2025,
        horizon=horizon,
        embargo_days=embargo_days,
        n_trials=10,
    )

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
    # Exact objective match: -(eta/2) * ||dw||_2^2 == -quad_impact_coeff * ||dw||_2^2
    eta_impact = 2.0 * quad_impact_coeff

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
    # 2x2 factorial decomposition separating RMT correlation clipping from 21d EWMA vol scaling
    # (unconstrained zero-alpha portfolio, 1^T w = 1, isolating pure covariance estimation error)
    ones = np.ones(n_assets, dtype=np.float64)
    gmv_ret_raw_252 = np.zeros(n_oos, dtype=np.float64)
    gmv_ret_rmt_252 = np.zeros(n_oos, dtype=np.float64)
    gmv_ret_raw_ewma = np.zeros(n_oos, dtype=np.float64)
    gmv_ret_rmt_ewma = np.zeros(n_oos, dtype=np.float64)
    jitter = 1e-9 * np.eye(n_assets)
    for idx in range(n_oos):
        cov_s = cov_sample_list[idx]
        cov_r = cov_rmt_list[idx]
        sig_s = np.sqrt(np.maximum(np.diag(cov_s), 1e-12))
        sig_e = ewma_vols[idx]
        corr_s = cov_s / np.outer(sig_s, sig_s)
        corr_r = cov_r / np.outer(sig_e, sig_e)
        cov_rmt_252 = corr_r * np.outer(sig_s, sig_s)
        cov_raw_ewma = corr_s * np.outer(sig_e, sig_e)

        rn = oos_next_returns[idx]
        for cov_mat, out_arr in (
            (cov_s, gmv_ret_raw_252),
            (cov_rmt_252, gmv_ret_rmt_252),
            (cov_raw_ewma, gmv_ret_raw_ewma),
            (cov_r, gmv_ret_rmt_ewma),
        ):
            w_gmv = np.linalg.solve(cov_mat + jitter, ones)
            w_gmv /= float(np.sum(w_gmv))
            out_arr[idx] = float(np.dot(w_gmv, rn))

    oos_vol_sample = float(np.std(gmv_ret_raw_252, ddof=1) * np.sqrt(252.0))
    oos_vol_rmt_252 = float(np.std(gmv_ret_rmt_252, ddof=1) * np.sqrt(252.0))
    oos_vol_raw_ewma = float(np.std(gmv_ret_raw_ewma, ddof=1) * np.sqrt(252.0))
    oos_vol_rmt = float(np.std(gmv_ret_rmt_ewma, ddof=1) * np.sqrt(252.0))

    # 7. IC Diagnostics, Marginal & Cumulative Horizon Decay, and Real-Trial DSR
    ic_ols = compute_daily_rank_ic(preds_ols, y_fwd_raw, decision_indices)
    ic_ridge = compute_daily_rank_ic(preds_ridge, y_fwd_raw, decision_indices)
    ic_gbdt = compute_daily_rank_ic(preds_gbdt, y_fwd_raw, decision_indices)
    ic_ens = compute_daily_rank_ic(preds_ens, y_fwd_raw, decision_indices)

    stats_ols = compute_ic_stats(ic_ols, horizon=horizon)
    stats_ridge = compute_ic_stats(ic_ridge, horizon=horizon)
    stats_gbdt = compute_ic_stats(ic_gbdt, horizon=horizon)
    stats_ens = compute_ic_stats(ic_ens, horizon=horizon)
    hac_lag = int(round(stats_ens["hacLag"]))

    ic_decay_both = compute_ic_decay(
        preds_ridge=preds_ridge,
        preds_gbdt=preds_gbdt,
        preds_ensemble=preds_ens,
        returns=panel.returns,
        eval_indices=decision_indices,
        horizons=(1, 2, 5, 10, 20),
        mode="both",
    )

    # Strictly REAL evaluated strategy trials only (zero synthetic/hardcoded multipliers)
    real_trials = [
        ("OLS Baseline (RMT+TC)", bt_ols),
        ("SVD Ridge (RMT+TC)", bt_ridge),
        ("Shallow GBDT (RMT+TC)", bt_gbdt),
        ("IC-Weighted Ensemble (RMT+TC)", bt_rmt_tc_ens),
        ("Sample-Cov Markowitz (No TC)", bt_sample_mkw),
        ("RMT Markowitz (No TC)", bt_rmt_mkw_notc),
        ("Naive Decile Long-Short", bt_decile),
    ]
    trial_daily_sharpes = [bt.net_sharpe / float(np.sqrt(252.0)) for _, bt in real_trials]
    dsr_ens = compute_deflated_sharpe_diagnostics(
        bt_rmt_tc_ens.net_daily_returns,
        trial_daily_sharpes=trial_daily_sharpes,
    )
    best_trial_name, best_trial_bt = max(real_trials, key=lambda item: item[1].net_sharpe)
    dsr_best = compute_deflated_sharpe_diagnostics(
        best_trial_bt.net_daily_returns,
        trial_daily_sharpes=trial_daily_sharpes,
    )
    dsr_prob = dsr_ens["dsrProb"]

    # Cross-trial return correlation (tracks non-independence of the M=7 trials)
    ret_mat_trials = np.vstack([bt.net_daily_returns for _, bt in real_trials])
    trial_corr_mat = np.corrcoef(ret_mat_trials)
    tri_idx = np.triu_indices(len(real_trials), k=1)
    mean_trial_ret_corr = float(np.mean(trial_corr_mat[tri_idx]))
    ridge_gbdt_pred_corr = float(
        np.mean(
            [
                np.corrcoef(preds_ridge[i], preds_gbdt[i])[0, 1]
                for i in range(n_oos)
                if np.std(preds_ridge[i]) > 1e-12 and np.std(preds_gbdt[i]) > 1e-12
            ]
        )
    )

    def _ablation_row(label: str, bt_res: Any) -> Dict[str, Any]:
        return {
            "name": label,
            "grossSharpe": round(float(bt_res.gross_sharpe), 4),
            "netSharpe": round(float(bt_res.net_sharpe), 4),
            "realizedAnnVol": round(float(bt_res.realized_ann_vol), 5),
            "dailyTurnover": round(float(bt_res.daily_turnover), 5),
            "annualTurnover": round(float(bt_res.annual_turnover), 3),
            "maxDrawdown": round(float(bt_res.max_drawdown), 5),
            "totalLinearCost": round(float(np.sum(bt_res.daily_linear_cost)), 5),
            "totalQuadCost": round(float(np.sum(bt_res.daily_quad_cost)), 5),
            "breakevenCostBps": round(float(bt_res.breakeven_cost_bps), 2),
        }

    portfolio_ablation = [
        _ablation_row("Sample-Cov Markowitz (No TC)", bt_sample_mkw),
        _ablation_row("RMT Markowitz (No TC)", bt_rmt_mkw_notc),
        _ablation_row("RMT + TC-Aware ADMM (Optimal)", bt_rmt_tc_ens),
        _ablation_row("Naive Decile Long-Short", bt_decile),
    ]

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

    is_synthetic = not panel.source.startswith("stooq_")
    results_json: Dict[str, Any] = {
        "metadata": {
            "title": "Cross-Sectional Statistical Arbitrage: Purged Walk-Forward ML, Marchenko-Pastur RMT & TC-Aware Optimization",
            "nAssets": int(n_assets),
            "nDays": int(n_days),
            "oosDays": int(n_oos),
            "horizonDays": int(horizon),
            "costBps": float(cost_bps),
            "quadImpactCoeff": float(quad_impact_coeff),
            "embargoDays": int(embargo_days),
            "warmupDays": int(warmup_days),
            "nFolds": int(len(folds)),
            "hacLag": int(hac_lag),
            "dataSource": str(panel.source),
            "isSynthetic": bool(is_synthetic),
            "trueDailyR2": round(float(panel.true_daily_r2), 6),
        },
        "models": models_summary,
        "strategies": {
            "dates": [d.strftime("%Y-%m-%d") for d in oos_dates],
            "rmtTcOptimalNetCumRet": [round(float(x), 6) for x in bt_rmt_tc_ens.net_cum_returns],
            "rmtTcOptimalGrossCumRet": [round(float(x), 6) for x in bt_rmt_tc_ens.gross_cum_returns],
            "sampleMarkowitzNetCumRet": [round(float(x), 6) for x in bt_sample_mkw.net_cum_returns],
            "rmtNoTcMarkowitzNetCumRet": [round(float(x), 6) for x in bt_rmt_mkw_notc.net_cum_returns],
            "naiveDecileNetCumRet": [round(float(x), 6) for x in bt_decile.net_cum_returns],
        },
        # Marginal single-day Rank IC: IC(s_t, r_{t+k}) (true alpha decay)
        "icDecay": [
            {
                "horizon": int(row["horizon"]),
                "ridgeIC": round(float(row["ridgeIC"]), 5),
                "gbdtIC": round(float(row["gbdtIC"]), 5),
                "ensembleIC": round(float(row["ensembleIC"]), 5),
            }
            for row in ic_decay_both
        ],
        # Cumulative compounded forward Rank IC: IC(s_t, r_{t+1..t+h})
        "icCumulative": [
            {
                "horizon": int(row["horizon"]),
                "ridgeIC": round(float(row["cumRidgeIC"]), 5),
                "gbdtIC": round(float(row["cumGbdtIC"]), 5),
                "ensembleIC": round(float(row["cumEnsembleIC"]), 5),
            }
            for row in ic_decay_both
        ],
        "leakageExperiment": {
            "naiveKFoldNoiseSharpe": round(float(leakage_exp["naiveKFoldNoiseSharpe"]), 4),
            "purgedWalkForwardNoiseSharpe": round(float(leakage_exp["purgedWalkForwardNoiseSharpe"]), 4),
            "naiveKFoldNoiseIC": round(float(leakage_exp["naiveKFoldNoiseIC"]), 5),
            "purgedWalkForwardNoiseIC": round(float(leakage_exp["purgedWalkForwardNoiseIC"]), 5),
            "naiveKFoldNoiseSharpeStd": round(float(leakage_exp["naiveKFoldNoiseSharpeStd"]), 4),
            "purgedWalkForwardNoiseSharpeStd": round(float(leakage_exp["purgedWalkForwardNoiseSharpeStd"]), 4),
            "nTrials": int(leakage_exp["nTrials"]),
            "estimator": str(leakage_exp["estimator"]),
        },
        "rmtDiagnostics": {
            "qRatio": round(float(rep_diag.q_ratio), 5),
            "lambdaPlus": round(float(rep_diag.lambda_plus), 4),
            "rawConditionNumber": round(float(np.median(raw_cond_series)), 2),
            "rmtConditionNumber": round(float(np.median(rmt_cond_series)), 2),
            "oosRealizedVolSample": round(oos_vol_sample, 5),
            "oosRealizedVolRmt": round(oos_vol_rmt, 5),
            "oosVolBasis": "unconstrained_zero_alpha_gmv",
            "markowitzRealizedVolSample": round(float(bt_sample_mkw.realized_ann_vol), 5),
            "markowitzRealizedVolRmtNoTc": round(float(bt_rmt_mkw_notc.realized_ann_vol), 5),
            "markowitzRealizedVolRmtTc": round(float(bt_rmt_tc_ens.realized_ann_vol), 5),
            "gmvVolDecomposition": {
                "rawCorrSampleVol252d": round(oos_vol_sample, 5),
                "rmtCorrSampleVol252d": round(oos_vol_rmt_252, 5),
                "rawCorrEwmaVol21d": round(oos_vol_raw_ewma, 5),
                "rmtCorrEwmaVol21d": round(oos_vol_rmt, 5),
            },
        },
        "portfolioAblation": portfolio_ablation,
        "dsrDiagnostics": {
            "nTrials": int(len(real_trials)),
            "trialNames": [name for name, _ in real_trials],
            "trialAnnSharpes": [round(float(bt.net_sharpe), 4) for _, bt in real_trials],
            "rawTrialVarDaily": round(float(dsr_ens["rawTrialVarDaily"]), 6),
            "trialVarDaily": round(float(dsr_ens["trialVarDaily"]), 6),
            "usedVarianceFloor": bool(dsr_ens["usedVarianceFloor"] > 0.5),
            "sr0Daily": round(float(dsr_ens["sr0Daily"]), 5),
            "sr0Ann": round(float(dsr_ens["sr0Ann"]), 4),
            "meanPairwiseReturnCorr": round(mean_trial_ret_corr, 4),
            "ridgeGbdtPredCorr": round(ridge_gbdt_pred_corr, 4),
            "ensemble": {
                "name": "IC-Weighted Ensemble (RMT+TC)",
                "netSharpe": round(float(bt_rmt_tc_ens.net_sharpe), 4),
                "dailySharpe": round(float(dsr_ens["dailySharpe"]), 5),
                "skewness": round(float(dsr_ens["skewness"]), 4),
                "pearsonKurtosis": round(float(dsr_ens["pearsonKurtosis"]), 4),
                "zStat": round(float(dsr_ens["zStat"]), 4),
                "dsrProb": round(float(dsr_ens["dsrProb"]), 4),
            },
            "bestTrial": {
                "name": str(best_trial_name),
                "netSharpe": round(float(best_trial_bt.net_sharpe), 4),
                "dailySharpe": round(float(dsr_best["dailySharpe"]), 5),
                "skewness": round(float(dsr_best["skewness"]), 4),
                "pearsonKurtosis": round(float(dsr_best["pearsonKurtosis"]), 4),
                "zStat": round(float(dsr_best["zStat"]), 4),
                "dsrProb": round(float(dsr_best["dsrProb"]), 4),
            },
            "note": (
                "Computed strictly from the M=7 real backtested strategy trials (zero synthetic multipliers). "
                "Positive cross-trial return correlation reduces effective independent trials N_eff < M."
            ),
        },
        "modelConfig": {
            "ridgeAlphaGrid": [float(a) for a in ridge_template.alphas],
            "ridgeTuningMetric": str(ridge_template.tuning_metric),
            "ridgeSelectedAlphaCounts": dict(sorted(ridge_alpha_counts.items(), key=lambda kv: float(kv[0]))),
            "gbdt": {
                "nEstimators": int(gbdt_cfg["n_estimators"]),
                "learningRate": float(gbdt_cfg["learning_rate"]),
                "nBins": int(gbdt_cfg["n_bins"]),
                "l2Reg": float(gbdt_cfg["l2_reg"]),
                "minLeafSamples": int(gbdt_cfg["min_leaf_samples"]),
                "subsample": float(gbdt_cfg["subsample"]),
            },
            "optimizer": {
                "icScale": float(ic_scale),
                "gammaRisk": float(gamma_risk),
                "lambdaTc": round(float(lam_tc), 6),
                "etaImpact": round(float(eta_impact), 6),
                "covWindowDays": int(cov_window),
                "ewmaVolHalflife": 21.0,
                "maxGross": 2.0,
                "maxPos": 0.05,
                "admmMaxIter": 120,
                "fistaMaxIter": 120,
            },
            "hacDiagnostics": {
                "neweyWestLag": int(hac_lag),
                "hansenHodrickOverlapLag": int(max(horizon - 1, 0)),
                "ensembleNeweyWestTStat": round(float(stats_ens["icTStat"]), 3),
                "ensembleHansenHodrickTStat": round(float(stats_ens["hhTStat"]), 3),
            },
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
                "rmtNoTcMarkowitzNetCumRet": bt_rmt_mkw_notc.net_cum_returns,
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
            cost_bps=cost_bps,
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
            ic_cumulative=results_json["icCumulative"],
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
        f"DSR (M={len(real_trials)} real trials, zero fake multipliers): "
        f"var_sr={dsr_ens['trialVarDaily']:.6f} (floor={dsr_ens['usedVarianceFloor'] > 0.5}), "
        f"SR0_ann={dsr_ens['sr0Ann']:.3f}, mean_ret_corr={mean_trial_ret_corr:.3f}, "
        f"ridge_gbdt_pred_corr={ridge_gbdt_pred_corr:.3f} | "
        f"Ensemble DSR={dsr_ens['dsrProb']*100:.1f}% | "
        f"Best ({best_trial_name}, SR={best_trial_bt.net_sharpe:.2f}) DSR={dsr_best['dsrProb']*100:.1f}%"
    )
    print(
        f"Ridge Inner-CV (MSE) Selected Alphas (36 folds): {results_json['modelConfig']['ridgeSelectedAlphaCounts']}"
    )
    print(
        f"HAC Lag: Newey-West L={hac_lag} (Ensemble t={stats_ens['icTStat']:.2f}) | "
        f"Hansen-Hodrick MA({max(horizon-1,0)}) ref t={stats_ens['hhTStat']:.2f}"
    )
    print(
        f"GMV OOS Vol 2x2: raw+252d={oos_vol_sample*100:.2f}%, rmt+252d={oos_vol_rmt_252*100:.2f}%, "
        f"raw+21d={oos_vol_raw_ewma*100:.2f}%, rmt+21d={oos_vol_rmt*100:.2f}% | "
        f"Alpha Markowitz Vol: sample={bt_sample_mkw.realized_ann_vol*100:.2f}%, "
        f"rmt_notc={bt_rmt_mkw_notc.realized_ann_vol*100:.2f}%, "
        f"rmt_tc={bt_rmt_tc_ens.realized_ann_vol*100:.2f}%"
    )
    print(
        f"Benchmarks (Net SR): Sample-Cov Markowitz = {bt_sample_mkw.net_sharpe:.2f} | "
        f"RMT No-TC Markowitz = {bt_rmt_mkw_notc.net_sharpe:.2f} | "
        f"Naive Decile = {bt_decile.net_sharpe:.2f}"
    )
    print(
        f"Leakage Proof (White Noise, n={int(leakage_exp['nTrials'])} trials, per-asset RBF KRR): "
        f"Naive K-Fold SR = {float(leakage_exp['naiveKFoldNoiseSharpe']):+.2f} "
        f"(IC={float(leakage_exp['naiveKFoldNoiseIC']):+.4f}) vs Purged WF SR = "
        f"{float(leakage_exp['purgedWalkForwardNoiseSharpe']):+.2f} "
        f"(±{float(leakage_exp['purgedWalkForwardNoiseSharpeStd']):.2f}, "
        f"IC={float(leakage_exp['purgedWalkForwardNoiseIC']):+.4f})"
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
