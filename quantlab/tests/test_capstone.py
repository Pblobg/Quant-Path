"""Comprehensive Unit & Integration Test Suite for QuantPath Flagship Capstone.

Verifies:
1. Universe generator properties (dimensions, determinism, fat tails, realistic R^2).
2. Strict feature causality (perturbing future prices/returns/volume has ZERO effect
   on past features) and cross-sectional normalization (mean=0, std=1, winsorized).
3. Purged & Embargoed Walk-Forward CV separation invariants (no label overlap).
4. White-Noise Leakage Experiment proof (Naive K-Fold Sharpe > 1.5 vs Purged ~ 0).
5. Pure-NumPy Alpha Models (OLS, SVD Ridge, Depth-2 GBDT, IC-Weighted Ensemble).
6. Marchenko-Pastur RMT covariance cleaning (PSD, symmetry, condition number reduction).
7. TC-aware ADMM portfolio optimizer (exact dollar neutrality, leverage & position bounds,
   turnover suppression when lambda_tc > 0).
8. Backtest statistics & Bailey-Lopez de Prado Deflated Sharpe Ratio bounds.
9. End-to-end JSON schema validity (exact keys, zero NaN/Inf/null) & artifact creation.
"""

from __future__ import annotations

import json
import math
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from scipy.stats import kurtosis, norm, skew, spearmanr

from quantlab.capstone.alpha_models import (
    ICWeightedEnsemble,
    OLSAlphaModel,
    RidgeAlphaModel,
    ShallowGBDTAlphaModel,
    _mean_cross_sectional_ic,
)
from quantlab.capstone.backtest_stats import (
    EULER_MASCHERONI,
    compute_deflated_sharpe_diagnostics,
    compute_deflated_sharpe_ratio,
    compute_ic_decay,
    compute_ic_stats,
    compute_max_drawdown,
    default_newey_west_lag,
    hansen_hodrick_tstat,
    newey_west_tstat,
    simulate_portfolio_returns,
)
from quantlab.capstone.features import (
    build_features,
    build_forward_returns,
    cross_sectional_rank_norm,
)
from quantlab.capstone.purged_cv import PurgedKFold, PurgedWalkForwardCV, run_leakage_experiment
from quantlab.capstone.risk_optimizer import (
    project_portfolio_constraints,
    rmt_denoise_covariance,
    sample_markowitz_weights,
    solve_tc_aware_portfolio,
)
from quantlab.capstone.run_capstone import OUTPUT_DIR, WEB_JSON_PATH, run_capstone_pipeline
from quantlab.capstone.universe import (
    STOOQ_BASKET,
    EquityPanel,
    generate_universe,
    load_stooq_universe,
)


def _check_all_finite(obj: object) -> bool:
    if obj is None:
        return False
    if isinstance(obj, bool):
        return True
    if isinstance(obj, (int, float)):
        return math.isfinite(float(obj))
    if isinstance(obj, dict):
        return all(_check_all_finite(v) for v in obj.values())
    if isinstance(obj, list):
        return all(_check_all_finite(v) for v in obj)
    return True


class TestCapstonePipeline(unittest.TestCase):
    """Research-grade verification suite for quantlab/capstone."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.panel = generate_universe(n_assets=80, n_days=1260, seed=42)

    def test_01_universe_properties_and_determinism(self) -> None:
        p1 = self.panel
        p2 = generate_universe(n_assets=80, n_days=1260, seed=42)
        self.assertEqual(p1.returns.shape, (1260, 80))
        self.assertEqual(len(p1.tickers), 80)
        self.assertEqual(len(np.unique(p1.sectors)), 5)
        self.assertTrue(np.all(np.isfinite(p1.returns)))
        self.assertTrue(np.all(p1.close > 0.0))
        self.assertTrue(np.allclose(p1.returns, p2.returns))
        # Fat tails: excess kurtosis > 0.5
        avg_kurt = float(np.mean(kurtosis(p1.returns[65:], axis=0, fisher=True)))
        self.assertGreater(avg_kurt, 0.5)
        # Realistic low-SNR daily R^2 in [0.001, 0.01]
        self.assertGreater(p1.true_daily_r2, 0.001)
        self.assertLess(p1.true_daily_r2, 0.012)

    def test_02_features_strict_causality_and_normalization(self) -> None:
        X_base, names = build_features(self.panel)
        self.assertEqual(X_base.shape, (1260, 80, 10))
        self.assertEqual(len(names), 10)
        self.assertTrue(np.all(np.isfinite(X_base)))

        # Cross-sectional mean ~ 0, std ~ 1, winsorized after warmup
        post = X_base[70:]
        cs_means = np.mean(post, axis=1)
        cs_stds = np.std(post, axis=1)
        self.assertLess(float(np.max(np.abs(cs_means))), 1e-10)
        self.assertLess(float(np.max(np.abs(cs_stds - 1.0))), 1e-10)
        self.assertLessEqual(float(np.max(np.abs(post))), 4.0)

        # Strict causality test: radically corrupt ALL data strictly after t0 = 600
        t0 = 600
        ret_mod = self.panel.returns.copy()
        dv_mod = self.panel.dollar_volume.copy()
        high_mod = self.panel.high.copy()
        low_mod = self.panel.low.copy()
        ret_mod[t0 + 1 :] = -ret_mod[t0 + 1 :] * 3.0 + 0.05
        dv_mod[t0 + 1 :] = dv_mod[t0 + 1 :] * 10.0
        high_mod[t0 + 1 :] = high_mod[t0 + 1 :] * 2.5
        low_mod[t0 + 1 :] = low_mod[t0 + 1 :] * 0.5

        perturbed = EquityPanel(
            dates=self.panel.dates,
            tickers=self.panel.tickers,
            sectors=self.panel.sectors,
            sector_names=self.panel.sector_names,
            close=self.panel.close,
            open_price=self.panel.open_price,
            high=high_mod,
            low=low_mod,
            returns=ret_mod,
            volume=self.panel.volume,
            dollar_volume=dv_mod,
            source="perturbed_test",
            true_daily_r2=self.panel.true_daily_r2,
        )
        X_mod, _ = build_features(perturbed)
        # Every feature on dates <= t0 MUST be bit-for-bit identical!
        np.testing.assert_array_equal(X_base[: t0 + 1], X_mod[: t0 + 1])

    def test_03_purged_cv_zero_overlap_invariants(self) -> None:
        horizon = 5
        embargo = 5
        wf = PurgedWalkForwardCV(
            n_days=1259,
            min_train_start=65,
            first_oos_date=503,
            test_block_size=21,
            horizon=horizon,
            embargo_days=embargo,
        )
        folds = wf.split()
        self.assertGreaterEqual(len(folds), 30)
        for fold in folds:
            self.assertGreater(len(fold.train_dates), 0)
            self.assertGreater(len(fold.test_dates), 0)
            # Strict purge + embargo gap
            self.assertLessEqual(
                int(np.max(fold.train_dates)) + horizon + embargo,
                int(np.min(fold.test_dates)),
            )
            # Zero index intersection
            self.assertFalse(np.any(np.isin(fold.train_dates, fold.test_dates)))

        # Also check inner PurgedKFold
        pkf = PurgedKFold(n_splits=3, horizon=horizon, embargo_days=embargo)
        dates = np.arange(65, 500, dtype=np.int64)
        for tr_pos, val_pos in pkf.split(dates):
            tr_d = dates[tr_pos]
            val_d = dates[val_pos]
            v_min, v_max = int(np.min(val_d)), int(np.max(val_d))
            for td in tr_d:
                self.assertTrue(td <= v_min - horizon - embargo or td >= v_max + horizon + embargo)

    def test_04_white_noise_leakage_experiment_proof(self) -> None:
        leak = run_leakage_experiment(seed=2025, horizon=5, embargo_days=5)
        self.assertEqual(leak["nTrials"], 10)
        self.assertGreater(float(leak["naiveKFoldNoiseSharpe"]), 1.5)
        self.assertGreater(
            float(leak["naiveKFoldNoiseSharpe"]) - abs(float(leak["purgedWalkForwardNoiseSharpe"])),
            1.5,
        )
        self.assertLess(abs(float(leak["purgedWalkForwardNoiseSharpe"])), 1.5)
        self.assertLess(abs(float(leak["purgedWalkForwardNoiseIC"])), 0.04)
        self.assertGreater(float(leak["naiveKFoldNoiseIC"]), 0.12)

    def test_05_alpha_models_fit_and_predict(self) -> None:
        X, _ = build_features(self.panel)
        y_cs = build_forward_returns(self.panel.returns, horizon=5, cross_section_demean=True)
        y_raw = build_forward_returns(self.panel.returns, horizon=5, cross_section_demean=False)

        tr = np.arange(65, 490)
        te = np.arange(503, 560)

        ols = OLSAlphaModel().fit(X[tr], y_cs[tr], tr)
        p_ols = ols.predict(X[te])

        ridge = RidgeAlphaModel(horizon=5, embargo_days=5).fit(X[tr], y_cs[tr], tr)
        p_ridge = ridge.predict(X[te])

        gbdt = ShallowGBDTAlphaModel(n_estimators=25, seed=42).fit(X[tr], y_cs[tr], tr)
        p_gbdt = gbdt.predict(X[te])

        ens = ICWeightedEnsemble(horizon=5).combine(p_ridge, p_gbdt, y_raw, te)

        for pred in (p_ols, p_ridge, p_gbdt, ens):
            self.assertEqual(pred.shape, (len(te), 80))
            self.assertTrue(np.all(np.isfinite(pred)))

    def test_06_rmt_covariance_psd_and_conditioning(self) -> None:
        win = self.panel.returns[300:552]  # 252 x 80
        cov_rmt, cov_smp, diag = rmt_denoise_covariance(win, ewma_halflife=21.0)
        self.assertEqual(cov_rmt.shape, (80, 80))
        # Symmetry
        np.testing.assert_allclose(cov_rmt, cov_rmt.T, atol=1e-12)
        # Strict Positive Definiteness
        eigs = np.linalg.eigvalsh(cov_rmt)
        self.assertGreater(float(eigs[0]), 0.0)
        # Condition number strictly improved over raw sample covariance
        self.assertLess(diag.rmt_condition_number, diag.raw_condition_number)
        self.assertAlmostEqual(diag.q_ratio, 80.0 / 252.0, places=6)
        # Trace of cleaned correlation eigenvalues preserved (= N = 80)
        self.assertAlmostEqual(float(np.sum(diag.rmt_eigenvalues)), 80.0, places=4)

    def test_07_portfolio_constraints_and_tc_turnover_reduction(self) -> None:
        rng = np.random.default_rng(7)
        win = self.panel.returns[300:552]
        cov_rmt, _, _ = rmt_denoise_covariance(win)

        # Projection exactness on arbitrary vector
        z_raw = rng.normal(0.05, 0.25, size=80)
        w_proj = project_portfolio_constraints(z_raw, max_gross=2.0, max_pos=0.05)
        self.assertLess(abs(float(np.sum(w_proj))), 1e-6)
        self.assertLessEqual(float(np.sum(np.abs(w_proj))), 2.0 + 1e-6)
        self.assertLessEqual(float(np.max(np.abs(w_proj))), 0.05 + 1e-6)

        # TC-aware optimization vs zero-TC optimization from existing position
        w_prev = project_portfolio_constraints(rng.normal(0.0, 0.03, size=80), max_gross=2.0, max_pos=0.05)
        alpha = rng.normal(0.0, 0.0015, size=80)

        w_no_tc = solve_tc_aware_portfolio(
            alpha, cov_rmt, w_prev, gamma=12.0, lambda_tc=0.0, eta=0.0, max_gross=2.0, max_pos=0.05
        )
        w_with_tc = solve_tc_aware_portfolio(
            alpha, cov_rmt, w_prev, gamma=12.0, lambda_tc=0.0008, eta=0.0035, max_gross=2.0, max_pos=0.05
        )

        for w in (w_no_tc, w_with_tc):
            self.assertLess(abs(float(np.sum(w))), 1e-6)
            self.assertLessEqual(float(np.sum(np.abs(w))), 2.0 + 1e-6)
            self.assertLessEqual(float(np.max(np.abs(w))), 0.05 + 1e-6)

        # Positive TC penalty strictly lowers turnover relative to zero-TC
        to_no_tc = float(np.sum(np.abs(w_no_tc - w_prev)))
        to_with_tc = float(np.sum(np.abs(w_with_tc - w_prev)))
        self.assertLess(to_with_tc, to_no_tc)

    def test_08_backtest_and_dsr_bounds(self) -> None:
        rng = np.random.default_rng(99)
        ret = rng.normal(0.0004, 0.006, size=300)
        dsr = compute_deflated_sharpe_ratio(ret, trial_daily_sharpes=[0.01, 0.03, 0.06, 0.08])
        self.assertGreaterEqual(dsr, 0.0)
        self.assertLessEqual(dsr, 1.0)

        # Net Sharpe strictly less than Gross Sharpe under positive turnover and cost > 0
        w = np.zeros((40, 10))
        for t in range(40):
            v = rng.normal(0.0, 1.0, size=10)
            v -= np.mean(v)
            w[t] = 2.0 * v / np.sum(np.abs(v))
        r_mat = rng.normal(0.0, 0.01, size=(40, 10))
        bt = simulate_portfolio_returns(w, r_mat, cost_bps=8.0, quad_impact_coeff=0.002)
        self.assertLess(bt.net_sharpe, bt.gross_sharpe)
        self.assertLessEqual(bt.max_drawdown, 0.0)

    def test_09_end_to_end_artifacts_and_exact_json_schema(self) -> None:
        # Ensure pipeline artifacts exist (run if missing)
        if not WEB_JSON_PATH.exists():
            run_capstone_pipeline(use_stooq=False, seed=42, write_artifacts=True)

        required_files = [
            OUTPUT_DIR / "capstone_research_report.pdf",
            OUTPUT_DIR / "capstone_tearsheet.png",
            OUTPUT_DIR / "capstone_ic_analysis.png",
            OUTPUT_DIR / "capstone_rmt_spectrum.png",
            WEB_JSON_PATH,
        ]
        for path in required_files:
            self.assertTrue(path.exists(), f"Missing artifact: {path}")
            self.assertGreater(path.stat().st_size, 1024, f"Artifact too small: {path}")

        # PDF must be a valid PDF header and substantial multi-page report
        pdf_bytes = (OUTPUT_DIR / "capstone_research_report.pdf").read_bytes()
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        self.assertGreater(len(pdf_bytes), 20_000)

        # Validate backwards-compatible CapstoneResults schema + new diagnostic keys
        data = json.loads(WEB_JSON_PATH.read_text(encoding="utf-8"))
        self.assertTrue(_check_all_finite(data))

        required_top = {
            "metadata",
            "models",
            "strategies",
            "icDecay",
            "leakageExperiment",
            "rmtDiagnostics",
            "headlineMetrics",
        }
        self.assertTrue(required_top.issubset(set(data.keys())))
        self.assertTrue(
            {"icCumulative", "portfolioAblation", "dsrDiagnostics", "modelConfig"}.issubset(
                set(data.keys())
            )
        )

        self.assertTrue(
            {"title", "nAssets", "nDays", "oosDays", "horizonDays", "costBps"}.issubset(
                set(data["metadata"].keys())
            )
        )
        self.assertEqual(data["metadata"]["nAssets"], 80)
        self.assertEqual(data["metadata"]["nDays"], 1260)
        self.assertEqual(data["metadata"]["oosDays"], 756)
        self.assertEqual(data["metadata"]["horizonDays"], 5)
        self.assertEqual(data["metadata"]["hacLag"], 12)

        self.assertEqual(len(data["models"]), 4)
        for m in data["models"]:
            self.assertEqual(
                set(m.keys()),
                {
                    "name",
                    "meanRankIC",
                    "icir",
                    "icTStat",
                    "grossSharpe",
                    "netSharpe",
                    "annualTurnover",
                    "maxDrawdown",
                },
            )

        strat = data["strategies"]
        required_strat = {
            "dates",
            "rmtTcOptimalNetCumRet",
            "rmtTcOptimalGrossCumRet",
            "sampleMarkowitzNetCumRet",
            "naiveDecileNetCumRet",
            "rmtNoTcMarkowitzNetCumRet",
        }
        self.assertTrue(required_strat.issubset(set(strat.keys())))
        n_oos = data["metadata"]["oosDays"]
        for k in strat:
            self.assertEqual(len(strat[k]), n_oos)

        self.assertEqual([row["horizon"] for row in data["icDecay"]], [1, 2, 5, 10, 20])
        for row in data["icDecay"]:
            self.assertEqual(set(row.keys()), {"horizon", "ridgeIC", "gbdtIC", "ensembleIC"})
        self.assertEqual([row["horizon"] for row in data["icCumulative"]], [1, 2, 5, 10, 20])
        for row in data["icCumulative"]:
            self.assertEqual(set(row.keys()), {"horizon", "ridgeIC", "gbdtIC", "ensembleIC"})

        self.assertTrue(
            {
                "naiveKFoldNoiseSharpe",
                "purgedWalkForwardNoiseSharpe",
                "naiveKFoldNoiseIC",
                "purgedWalkForwardNoiseIC",
                "nTrials",
                "estimator",
            }.issubset(set(data["leakageExperiment"].keys()))
        )
        self.assertEqual(data["leakageExperiment"]["nTrials"], 10)

        self.assertTrue(
            {
                "qRatio",
                "lambdaPlus",
                "rawConditionNumber",
                "rmtConditionNumber",
                "oosRealizedVolSample",
                "oosRealizedVolRmt",
                "oosVolBasis",
                "gmvVolDecomposition",
                "markowitzRealizedVolSample",
                "markowitzRealizedVolRmtNoTc",
                "markowitzRealizedVolRmtTc",
            }.issubset(set(data["rmtDiagnostics"].keys()))
        )
        self.assertEqual(data["rmtDiagnostics"]["oosVolBasis"], "unconstrained_zero_alpha_gmv")
        self.assertEqual(
            set(data["rmtDiagnostics"]["gmvVolDecomposition"].keys()),
            {
                "rawCorrSampleVol252d",
                "rmtCorrSampleVol252d",
                "rawCorrEwmaVol21d",
                "rmtCorrEwmaVol21d",
            },
        )
        self.assertLess(
            data["rmtDiagnostics"]["rmtConditionNumber"],
            data["rmtDiagnostics"]["rawConditionNumber"],
        )
        self.assertEqual(len(data["portfolioAblation"]), 4)
        self.assertEqual(data["dsrDiagnostics"]["nTrials"], 7)
        self.assertEqual(len(data["dsrDiagnostics"]["trialAnnSharpes"]), 7)
        self.assertAlmostEqual(
            data["dsrDiagnostics"]["bestTrial"]["netSharpe"],
            max(data["dsrDiagnostics"]["trialAnnSharpes"]),
            places=4,
        )
        self.assertEqual(
            set(data["headlineMetrics"].keys()),
            {
                "netSharpe",
                "grossSharpe",
                "deflatedSharpeProb",
                "meanRankIC",
                "icir",
                "maxDrawdown",
                "dailyTurnover",
                "breakevenCostBps",
            },
        )

    def test_10_dsr_exact_formula_variance_floor_and_no_fake_trials(self) -> None:
        rng = np.random.default_rng(123)
        r = rng.normal(0.0007, 0.005, size=250)
        # Tightly clustered trials: raw variance < 1/T must trigger exact 1/T floor
        tight_trials = [0.10, 0.101, 0.102, 0.099]
        diag = compute_deflated_sharpe_diagnostics(r, tight_trials)
        self.assertEqual(diag["usedVarianceFloor"], 1.0)
        self.assertAlmostEqual(diag["trialVarDaily"], 1.0 / len(r), places=12)

        # Wide trials: match exact Bailey & Lopez de Prado (2014) formula
        wide_trials = [0.02, 0.05, 0.09, 0.14, 0.18, 0.21, 0.03]
        diag_w = compute_deflated_sharpe_diagnostics(r, wide_trials)
        self.assertEqual(diag_w["usedVarianceFloor"], 0.0)
        sr_hat = float(np.mean(r) / np.std(r, ddof=1))
        g3 = float(skew(r, bias=False))
        g4 = float(kurtosis(r, fisher=False, bias=False))
        std_sr = float(np.std(wide_trials, ddof=1))
        n = len(wide_trials)
        z1 = float(norm.ppf(1.0 - 1.0 / n))
        z2 = float(norm.ppf(1.0 - 1.0 / (n * np.e)))
        sr0 = std_sr * ((1.0 - EULER_MASCHERONI) * z1 + EULER_MASCHERONI * z2)
        denom = float(np.sqrt(1.0 - g3 * sr_hat + ((g4 - 1.0) / 4.0) * sr_hat ** 2))
        expected = float(norm.cdf((sr_hat - sr0) * np.sqrt(len(r) - 1) / denom))
        self.assertAlmostEqual(diag_w["dsrProb"], expected, places=12)
        self.assertAlmostEqual(compute_deflated_sharpe_ratio(r, wide_trials), expected, places=12)

        # Ensure run_capstone.py contains zero legacy synthetic multiplier hacks
        runner_src = (Path(__file__).resolve().parents[1] / "capstone" / "run_capstone.py").read_text(
            encoding="utf-8"
        )
        for bad_tok in ("* 0.92", "* 0.96", "* 0.88", "* 0.94", "* 0.85"):
            self.assertNotIn(bad_tok, runner_src)

    def test_11_gbdt_exact_bin_edge_routing_parity(self) -> None:
        X, _ = build_features(self.panel)
        y_cs = build_forward_returns(self.panel.returns, horizon=5, cross_section_demean=True)
        tr = np.arange(65, 320)
        te = np.arange(330, 380)

        gbdt = ShallowGBDTAlphaModel(
            n_estimators=20,
            learning_rate=0.08,
            n_bins=12,
            l2_reg=80.0,
            min_leaf_samples=80,
            subsample=0.80,
            seed=42,
        ).fit(X[tr], y_cs[tr], tr)

        X2_tr = X[tr].reshape(-1, X.shape[-1])
        X2_te = X[te].reshape(-1, X.shape[-1])
        qs = np.linspace(0.0, 1.0, gbdt.n_bins + 1)[1:-1]
        bin_edges = [np.unique(np.quantile(X2_tr[:, k], qs)) for k in range(X.shape[-1])]

        # Verify at least one exact bin-edge collision exists (discrete rank-norm grid)
        total_edge_hits = sum(
            int(np.sum(np.isin(X2_te[:, k], bin_edges[k]))) for k in range(X.shape[-1])
        )
        self.assertGreater(total_edge_hits, 0)

        # Verify 100% parity between side="left" histogram bin routing and x <= thr
        bins_te = np.column_stack(
            [np.searchsorted(bin_edges[k], X2_te[:, k], side="left") for k in range(X.shape[-1])]
        )
        for tree in gbdt.trees_:
            for feat, thr in ((tree.f0, tree.thr0), (tree.f_l, tree.thr_l), (tree.f_r, tree.thr_r)):
                b_idx = int(np.where(bin_edges[feat] == thr)[0][0])
                np.testing.assert_array_equal(bins_te[:, feat] <= b_idx, X2_te[:, feat] <= thr)

        # Also test synthetic dataset with heavy duplicate ties right on edges
        rng = np.random.default_rng(7)
        vals = np.array([-2.0, -1.0, 0.0, 1.0, 2.0])
        X_tie = rng.choice(vals, size=(80, 20, 3))
        y_tie = np.where(X_tie[:, :, 0] <= 0.0, -0.02, 0.02) + rng.normal(0, 0.001, size=(80, 20))
        m_tie = ShallowGBDTAlphaModel(n_estimators=10, n_bins=5, l2_reg=1.0, min_leaf_samples=20, seed=1)
        m_tie.fit(X_tie, y_tie)
        preds_tie = m_tie.predict(X_tie)
        # Samples with X == 0.0 MUST share the exact negative sign of X < 0.0
        self.assertLess(float(np.mean(preds_tie[X_tie[:, :, 0] == 0.0])), 0.0)
        self.assertGreater(float(np.mean(preds_tie[X_tie[:, :, 0] == 1.0])), 0.0)

    def test_12_newey_west_hac_lag_and_hansen_hodrick(self) -> None:
        self.assertEqual(default_newey_west_lag(horizon=1), 0)
        self.assertEqual(default_newey_west_lag(horizon=5, n_obs=752), 12)

        # Construct overlapping 5-day sum of i.i.d. shocks (true MA(4) overlap)
        rng = np.random.default_rng(314)
        eps = rng.normal(0.015, 0.12, size=800)
        ma4 = np.convolve(eps, np.ones(5), mode="valid")
        stats = compute_ic_stats(ma4, horizon=5)
        self.assertEqual(stats["hacLag"], 12.0)

        t_naive = newey_west_tstat(ma4, max_lag=0)
        t_short = newey_west_tstat(ma4, max_lag=4)
        t_nw12 = stats["icTStat"]
        t_hh = hansen_hodrick_tstat(ma4, overlap_lag=4)
        self.assertLess(t_nw12, t_short)
        self.assertLess(t_short, t_naive)
        # L=12 Bartlett tracks exact MA(4) Hansen-Hodrick much closer than L=4
        self.assertLess(abs(t_nw12 - t_hh), abs(t_short - t_hh))

    def test_13_tie_breaking_and_constant_prediction_ic(self) -> None:
        # All-finite row with exact ties must get average ranks (zero index bias)
        raw = np.array([[0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 1.0]])
        out = cross_sectional_rank_norm(raw)
        self.assertEqual(len(np.unique(np.round(out[0, :5], 12))), 1)
        self.assertEqual(len(np.unique(np.round(out[0, 5:], 12))), 1)
        self.assertAlmostEqual(float(np.mean(out[0])), 0.0, places=12)
        self.assertAlmostEqual(float(np.std(out[0])), 1.0, places=12)

        # Constant all-zero predictions MUST yield exact 0.0 Rank IC (not +1.0)
        y_trend = np.tile(np.arange(40, dtype=np.float64), (10, 1))
        self.assertEqual(_mean_cross_sectional_ic(np.zeros((10, 40)), y_trend), 0.0)
        self.assertEqual(_mean_cross_sectional_ic(np.full((10, 40), 3.14), y_trend), 0.0)

        # Tied non-constant rows must match scipy.stats.spearmanr exactly
        p_tied = np.array([[1.0, 1.0, 2.0, 2.0, 3.0, 4.0, 4.0, 5.0]])
        y_tied = np.array([[1.0, 3.0, 2.0, 2.0, 5.0, 4.0, 6.0, 7.0]])
        ref_ic = float(spearmanr(p_tied[0], y_tied[0]).statistic)
        self.assertAlmostEqual(_mean_cross_sectional_ic(p_tied, y_tied), ref_ic, places=12)

    def test_14_marginal_vs_cumulative_ic_decay(self) -> None:
        rng = np.random.default_rng(2026)
        n_days, n_assets = 260, 40
        ret = rng.normal(0.0, 0.015, size=(n_days, n_assets))
        # Signal correlates strictly with next-day return r_{t+1} ONLY (zero correlation with r_{t+2..})
        eval_idx = np.arange(10, 220)
        sig = 0.6 * ret[eval_idx + 1] + 0.015 * rng.normal(0.0, 1.0, size=(len(eval_idx), n_assets))

        marg = compute_ic_decay(sig, sig, sig, ret, eval_idx, horizons=(1, 2, 5), mode="marginal")
        cum = compute_ic_decay(sig, sig, sig, ret, eval_idx, horizons=(1, 2, 5), mode="cumulative")
        both = compute_ic_decay(sig, sig, sig, ret, eval_idx, horizons=(1, 2, 5), mode="both")

        # Lag 1 matches between marginal and cumulative
        self.assertAlmostEqual(marg[0]["ensembleIC"], cum[0]["ensembleIC"], places=10)
        self.assertGreater(marg[0]["ensembleIC"], 0.35)
        # Marginal IC collapses to ~0 at lag 2 and 5, while cumulative remains > 0.15
        self.assertLess(abs(marg[1]["ensembleIC"]), 0.05)
        self.assertLess(abs(marg[2]["ensembleIC"]), 0.05)
        self.assertGreater(cum[2]["ensembleIC"], 0.15)
        for m_row, c_row, b_row in zip(marg, cum, both):
            self.assertAlmostEqual(b_row["ensembleIC"], m_row["ensembleIC"], places=12)
            self.assertAlmostEqual(b_row["cumEnsembleIC"], c_row["ensembleIC"], places=12)

    def test_15_admm_and_fista_tight_convergence(self) -> None:
        rng = np.random.default_rng(42)
        win = self.panel.returns[300:552]
        cov_rmt, cov_smp, _ = rmt_denoise_covariance(win)
        w_prev = project_portfolio_constraints(rng.normal(0.0, 0.025, size=80), 2.0, 0.05)
        alpha = rng.normal(0.0, 0.001, size=80)

        # ADMM default (max_iter=120, tol=1e-6) vs high-precision reference
        w_admm = solve_tc_aware_portfolio(
            alpha, cov_rmt, w_prev, gamma=22.0, lambda_tc=0.0008, eta=0.0040
        )
        w_admm_ref = solve_tc_aware_portfolio(
            alpha, cov_rmt, w_prev, gamma=22.0, lambda_tc=0.0008, eta=0.0040,
            max_iter=800, tol=1e-11,
        )
        self.assertLess(float(np.sum(np.abs(w_admm - w_admm_ref))), 1e-3)

        # FISTA Sample Markowitz default (max_iter=120) vs high-precision reference
        w_mkw = sample_markowitz_weights(alpha, cov_smp, gamma=22.0, w_init=w_prev)
        w_mkw_ref = solve_tc_aware_portfolio(
            alpha, cov_smp + 1e-9 * np.eye(80), w_prev,
            gamma=22.0, lambda_tc=0.0, eta=0.0, max_iter=800, tol=1e-11,
        )
        self.assertLess(float(np.sum(np.abs(w_mkw - w_mkw_ref))), 1e-2)

    def test_16_ridge_closed_form_mdd_nav_and_stooq_no_bfill(self) -> None:
        # 1. Closed-form Ridge verification & expanded grid upper bound
        ridge_def = RidgeAlphaModel()
        self.assertGreaterEqual(max(ridge_def.alphas), 1_000_000.0)
        rng = np.random.default_rng(5)
        X_s = rng.normal(size=(20, 10, 4))
        y_s = rng.normal(size=(20, 10))
        a_val = 500.0
        rm = RidgeAlphaModel(alphas=(a_val,)).fit(X_s, y_s)
        X2 = X_s.reshape(-1, 4)
        y2 = y_s.reshape(-1)
        Xc = X2 - X2.mean(axis=0)
        yc = y2 - y2.mean()
        ref_coef = np.linalg.solve(Xc.T @ Xc + a_val * np.eye(4), Xc.T @ yc)
        np.testing.assert_allclose(rm.coef_, ref_coef, atol=1e-12)

        # 2. Max drawdown anchors at initial NAV = 1.0 (captures day-0 loss)
        self.assertAlmostEqual(compute_max_drawdown(np.array([-0.10, 0.0, 0.05])), -0.10, places=12)

        # 3. Stooq basket ticker fixes ("schw", "fdx", no "sch")
        all_syms = {s for syms in STOOQ_BASKET.values() for s in syms}
        self.assertIn("schw", all_syms)
        self.assertNotIn("sch", all_syms)
        self.assertIn("fdx", all_syms)

        # 4. load_stooq_universe must NOT backfill future OHL/Volume onto row 0
        csv_lines = ["Date,Open,High,Low,Close,Volume"]
        dates_str = [f"2024-01-{d:02d}" for d in range(1, 11)]
        # Row 0 has valid Close=100.0 but missing O/H/L/Volume; row 1 spikes to 999.0 / 999999
        csv_lines.append(f"{dates_str[0]},,,,100.0,")
        csv_lines.append(f"{dates_str[1]},999.0,999.0,999.0,101.0,999999")
        for i in range(2, 10):
            c = 100.0 + i
            csv_lines.append(f"{dates_str[i]},{c},{c+1},{c-1},{c},50000")
        csv_bytes = "\n".join(csv_lines).encode("utf-8")

        class _FakeResp:
            headers = {"Content-Length": str(len(csv_bytes))}
            def __init__(self, url: str) -> None:
                self._url = url
                self._pos = 0
            def geturl(self) -> str:
                return self._url
            def read(self, n: int = -1) -> bytes:
                if self._pos >= len(csv_bytes):
                    return b""
                chunk = csv_bytes[self._pos:] if n < 0 else csv_bytes[self._pos:self._pos + n]
                self._pos += len(chunk)
                return chunk
            def __enter__(self) -> "_FakeResp":
                return self
            def __exit__(self, *args: object) -> None:
                return None

        class _FakeOpener:
            def open(self, req: object, timeout: float = 4.0) -> _FakeResp:
                return _FakeResp(getattr(req, "full_url", "https://stooq.com/q/d/l/?s=aapl.us&i=d"))

        with patch("quantlab.capstone.universe.build_safe_stooq_opener", return_value=_FakeOpener()):
            panel_stooq = load_stooq_universe(n_days=10, min_assets=5)

        self.assertTrue(panel_stooq.source.startswith("stooq_real_equities_"))
        # Row 0 O/H/L MUST equal contemporaneous Close (100.0), NOT future row 1's 999.0!
        np.testing.assert_allclose(panel_stooq.open_price[0], 100.0)
        np.testing.assert_allclose(panel_stooq.high[0], 100.0)
        np.testing.assert_allclose(panel_stooq.low[0], 100.0)
        # Row 0 Volume MUST equal 1.0 fallback, NOT future row 1's 999999!
        np.testing.assert_allclose(panel_stooq.volume[0], 1.0)


if __name__ == "__main__":
    unittest.main()
