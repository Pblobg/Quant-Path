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

import numpy as np
from scipy.stats import kurtosis

from quantlab.capstone.alpha_models import (
    ICWeightedEnsemble,
    OLSAlphaModel,
    RidgeAlphaModel,
    ShallowGBDTAlphaModel,
)
from quantlab.capstone.backtest_stats import (
    compute_deflated_sharpe_ratio,
    simulate_portfolio_returns,
)
from quantlab.capstone.features import build_features, build_forward_returns
from quantlab.capstone.purged_cv import PurgedKFold, PurgedWalkForwardCV, run_leakage_experiment
from quantlab.capstone.risk_optimizer import (
    project_portfolio_constraints,
    rmt_denoise_covariance,
    solve_tc_aware_portfolio,
)
from quantlab.capstone.run_capstone import OUTPUT_DIR, WEB_JSON_PATH, run_capstone_pipeline
from quantlab.capstone.universe import EquityPanel, generate_universe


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
        self.assertGreater(leak["naiveKFoldNoiseSharpe"], 1.5)
        self.assertGreater(
            leak["naiveKFoldNoiseSharpe"] - abs(leak["purgedWalkForwardNoiseSharpe"]),
            1.5,
        )
        self.assertLess(abs(leak["purgedWalkForwardNoiseIC"]), 0.04)
        self.assertGreater(leak["naiveKFoldNoiseIC"], 0.12)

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

        # Validate EXACT JSON schema and zero NaN/Inf/null
        data = json.loads(WEB_JSON_PATH.read_text(encoding="utf-8"))
        self.assertTrue(_check_all_finite(data))

        expected_top = {
            "metadata",
            "models",
            "strategies",
            "icDecay",
            "leakageExperiment",
            "rmtDiagnostics",
            "headlineMetrics",
        }
        self.assertEqual(set(data.keys()), expected_top)

        self.assertEqual(
            set(data["metadata"].keys()),
            {"title", "nAssets", "nDays", "oosDays", "horizonDays", "costBps"},
        )
        self.assertEqual(data["metadata"]["nAssets"], 80)
        self.assertEqual(data["metadata"]["nDays"], 1260)
        self.assertEqual(data["metadata"]["oosDays"], 756)
        self.assertEqual(data["metadata"]["horizonDays"], 5)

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
        self.assertEqual(
            set(strat.keys()),
            {
                "dates",
                "rmtTcOptimalNetCumRet",
                "rmtTcOptimalGrossCumRet",
                "sampleMarkowitzNetCumRet",
                "naiveDecileNetCumRet",
            },
        )
        n_oos = data["metadata"]["oosDays"]
        for k in strat:
            self.assertEqual(len(strat[k]), n_oos)

        self.assertEqual([row["horizon"] for row in data["icDecay"]], [1, 2, 5, 10, 20])
        for row in data["icDecay"]:
            self.assertEqual(set(row.keys()), {"horizon", "ridgeIC", "gbdtIC", "ensembleIC"})

        self.assertEqual(
            set(data["leakageExperiment"].keys()),
            {
                "naiveKFoldNoiseSharpe",
                "purgedWalkForwardNoiseSharpe",
                "naiveKFoldNoiseIC",
                "purgedWalkForwardNoiseIC",
            },
        )
        self.assertEqual(
            set(data["rmtDiagnostics"].keys()),
            {
                "qRatio",
                "lambdaPlus",
                "rawConditionNumber",
                "rmtConditionNumber",
                "oosRealizedVolSample",
                "oosRealizedVolRmt",
            },
        )
        self.assertLess(
            data["rmtDiagnostics"]["rmtConditionNumber"],
            data["rmtDiagnostics"]["rawConditionNumber"],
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


if __name__ == "__main__":
    unittest.main()
