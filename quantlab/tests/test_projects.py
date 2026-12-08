"""Comprehensive unittest suite for QuantPath data, core modules, and 3 mini-projects."""

from __future__ import annotations

import contextlib
import io
import unittest
import warnings
from unittest import mock

import numpy as np
import pandas as pd

from quantlab.core.cointegration_kalman import (
    adf_test,
    backtest_pair_strategy,
    fit_ou_ar1,
    fit_ou_mle,
    kalman_hedge_ratio,
    ols_static_hedge_ratio,
)
from quantlab.core.execution_almgren_chriss import (
    discrete_trade_schedule,
    efficient_execution_frontier,
    implementation_shortfall_moments,
    optimal_trading_rate,
    optimal_trajectory,
    simulate_execution_is,
)
from quantlab.core.hedging import (
    bs_greeks,
    bs_price,
    hedging_convergence_study,
    heston_call_price_fourier,
    heston_implied_vol_smile,
    heston_option_price_mc,
    implied_volatility,
    leland_adjusted_volatility,
    simulate_delta_hedging,
)
from quantlab.core.rmt_covariance import (
    evaluate_oos_portfolio,
    ledoit_wolf_shrinkage,
    marchenko_pastur_bounds,
    marchenko_pastur_pdf,
    markowitz_turnover_weights,
    minimum_variance_weights,
    rmt_clean_covariance,
    rmt_clip_correlation,
)
from quantlab.core.stochastic import (
    epps_effect,
    log_returns,
    stylized_facts_report,
)
from quantlab.data import market_fetcher as mf
from quantlab.data.market_fetcher import fetch_panel, fetch_stooq_ohlcv
from quantlab.data.synthetic_market import (
    simulate_cointegrated_pair,
    simulate_factor_panel,
    simulate_garch_student_t,
    simulate_gbm,
    simulate_heston,
    simulate_merton_jump_diffusion,
    simulate_ou_process,
)
from quantlab.projects.p1_delta_hedging_vol import (
    exercises as p1_ex,
    solutions as p1_sol,
)
from quantlab.projects.p2_ou_kalman_stat_arb import (
    exercises as p2_ex,
    project as p2_project,
    solutions as p2_sol,
)
from quantlab.projects.p3_rmt_portfolio import (
    exercises as p3_ex,
    solutions as p3_sol,
)


class TestDataAndStylizedFacts(unittest.TestCase):
    def test_deterministic_simulators(self) -> None:
        _, gbm1 = simulate_gbm(n_steps=50, n_paths=5, seed=42)
        _, gbm2 = simulate_gbm(n_steps=50, n_paths=5, seed=42)
        np.testing.assert_allclose(gbm1, gbm2)

        _, merton1 = simulate_merton_jump_diffusion(n_steps=50, n_paths=10, seed=42)
        _, merton2 = simulate_merton_jump_diffusion(n_steps=50, n_paths=10, seed=42)
        np.testing.assert_allclose(merton1, merton2)
        self.assertTrue(np.all(merton1 > 0.0))

        _, hs1, hv1 = simulate_heston(n_steps=50, n_paths=20, seed=42)
        _, hs2, hv2 = simulate_heston(n_steps=50, n_paths=20, seed=42)
        np.testing.assert_allclose(hs1, hs2)
        np.testing.assert_allclose(hv1, hv2)
        self.assertTrue(np.all(hv1 >= 0.0))

    def test_market_fetcher_offline_fallback(self) -> None:
        df, src = fetch_stooq_ohlcv("spy.us", allow_network=False, fallback_n_steps=120, seed=42)
        self.assertEqual(src, "synthetic_fallback")
        self.assertEqual(len(df), 120)
        for col in ("Open", "High", "Low", "Close", "Volume"):
            self.assertIn(col, df.columns)
        self.assertTrue((df["High"] >= df["Low"]).all())

        panel, sources = fetch_panel(["spy.us", "qqq.us"], allow_network=False, fallback_n_steps=80, seed=42)
        self.assertEqual(panel.shape, (80, 2))
        self.assertEqual(sources["spy.us"], "synthetic_fallback")

    def test_market_fetcher_validation_and_mixed_panel(self) -> None:
        class _FakeResp:
            def __init__(self, payload: bytes) -> None:
                self._buf = io.BytesIO(payload)
                self.headers: dict[str, str] = {}

            def geturl(self) -> str:
                return "https://stooq.com/q/d/l/?s=spy.us&i=d"

            def read(self, amt: int = -1) -> bytes:
                return self._buf.read(amt)

            def __enter__(self) -> _FakeResp:
                return self

            def __exit__(self, *args: object) -> None:
                return None

        # Non-numeric Close, non-positive Close, and duplicate Date (keep='last')
        rows = ["Date,Open,High,Low,Close,Volume"]
        for day in range(1, 26):
            close_val: object = 100.0 + day
            if day == 5:
                close_val = "BAD"
            elif day == 6:
                close_val = -5.0
            rows.append(f"2024-01-{day:02d},100.0,130.0,99.0,{close_val},1000")
        # Duplicate entry for 2024-01-10 with updated Close=155.5
        rows.append("2024-01-10,100.0,160.0,99.0,155.5,2000")

        fake_opener = mock.MagicMock()
        fake_opener.open.return_value = _FakeResp("\n".join(rows).encode("utf-8"))
        with mock.patch.object(mf, "build_safe_stooq_opener", return_value=fake_opener):
            df, src = fetch_stooq_ohlcv("spy.us", allow_network=True)
        self.assertEqual(src, "stooq")
        self.assertEqual(len(df), 23)  # 25 - 2 invalid rows; duplicate collapsed
        self.assertTrue(np.issubdtype(df["Close"].dtype, np.floating))
        self.assertTrue(df.index.is_unique)
        self.assertTrue(df.index.is_monotonic_increasing)
        self.assertTrue((df["Close"] > 0.0).all())
        self.assertAlmostEqual(float(df.loc[pd.Timestamp("2024-01-10"), "Close"]), 155.5)

        # Mostly corrupted CSV (< 20 valid rows) falls back to synthetic
        bad_rows = ["Date,Open,High,Low,Close,Volume"] + [
            f"2024-01-{d:02d},100,101,99,BAD,1000" for d in range(1, 26)
        ]
        fake_opener_bad = mock.MagicMock()
        fake_opener_bad.open.return_value = _FakeResp("\n".join(bad_rows).encode("utf-8"))
        with mock.patch.object(mf, "build_safe_stooq_opener", return_value=fake_opener_bad):
            df_fb, src_fb = fetch_stooq_ohlcv("spy.us", allow_network=True, fallback_n_steps=40, seed=7)
        self.assertEqual(src_fb, "synthetic_fallback")
        self.assertEqual(len(df_fb), 40)

        # Mixed live Stooq (2020-2026) + holiday gap + synthetic fallback (504 bdays)
        live_idx = pd.date_range("2020-01-02", "2026-01-02", freq="B")
        live_spy = pd.DataFrame({"Close": np.linspace(100.0, 200.0, len(live_idx))}, index=live_idx)
        live_ewu = pd.DataFrame(
            {"Close": np.linspace(50.0, 80.0, len(live_idx))}, index=live_idx
        ).drop(live_idx[10])  # 1-day holiday gap
        synth_qqq, _ = fetch_stooq_ohlcv("qqq.us", allow_network=False, fallback_n_steps=504, seed=59)

        with (
            mock.patch.object(
                mf,
                "fetch_stooq_ohlcv",
                side_effect=[
                    (live_spy, "stooq"),
                    (live_ewu, "stooq"),
                    (synth_qqq, "synthetic_fallback"),
                ],
            ),
            warnings.catch_warnings(record=True) as caught,
        ):
            warnings.simplefilter("always")
            mixed_panel, mixed_sources = fetch_panel(["spy.us", "ewu.us", "qqq.us"])

        self.assertTrue(any(issubclass(w.category, UserWarning) for w in caught))
        self.assertEqual(mixed_panel.shape, (len(live_idx), 3))
        self.assertFalse(mixed_panel.isna().any().any())
        self.assertEqual(mixed_sources["qqq.us"], "synthetic_fallback")
        stale_days = int((mixed_panel["qqq.us"].diff().dropna() == 0.0).sum())
        self.assertEqual(stale_days, 0)

    def test_garch_stylized_facts_and_epps(self) -> None:
        sim = simulate_garch_student_t(n_steps=3000, df=5.0, gamma=0.08, seed=42)
        report = stylized_facts_report(sim["returns"])
        self.assertGreater(report["excess_kurtosis"], 1.5)
        self.assertLess(report["student_t_nu"], 12.0)
        self.assertGreater(report["mean_abs_acf_1_10"], abs(report["mean_ret_acf_1_10"]))
        self.assertLess(report["mean_leverage_1_5"], 0.0)

        # Synthetic asynchronous / noisy pair for Epps effect check
        rng = np.random.default_rng(42)
        common = rng.normal(0.0, 0.01, size=2000)
        ra = common + rng.normal(0.0, 0.005, size=2000)
        rb = np.roll(common, 1) + rng.normal(0.0, 0.005, size=2000)
        epps = epps_effect(ra, rb, horizons=(1, 5, 20))
        self.assertLess(epps[1], epps[20])


class TestProject1HedgingAndVol(unittest.TestCase):
    def test_put_call_parity_and_greeks(self) -> None:
        S, r, sigma = 105.0, 0.04, 0.22
        for K in (85.0, 105.0, 125.0):
            for T in (0.25, 1.0):
                c = bs_price(S, K, T, r, sigma, option_type="call")
                p = bs_price(S, K, T, r, sigma, option_type="put")
                self.assertAlmostEqual(c - p, S - K * np.exp(-r * T), places=11)

                # Brent implied volatility round-trip
                iv_c = implied_volatility(c, S, K, T, r, option_type="call")
                iv_p = implied_volatility(p, S, K, T, r, option_type="put")
                self.assertAlmostEqual(iv_c, sigma, places=6)
                self.assertAlmostEqual(iv_p, sigma, places=6)

        # Finite-difference Greek verification
        K, T, eps_s, eps_v, eps_t = 100.0, 0.75, 1e-4, 1e-5, 1e-5
        g = bs_greeks(S, K, T, r, sigma, option_type="call")
        fd_delta = (bs_price(S + eps_s, K, T, r, sigma) - bs_price(S - eps_s, K, T, r, sigma)) / (2 * eps_s)
        fd_gamma = (
            bs_price(S + eps_s, K, T, r, sigma) - 2 * bs_price(S, K, T, r, sigma) + bs_price(S - eps_s, K, T, r, sigma)
        ) / (eps_s**2)
        fd_vega = (bs_price(S, K, T, r, sigma + eps_v) - bs_price(S, K, T, r, sigma - eps_v)) / (2 * eps_v)
        fd_theta = -(bs_price(S, K, T + eps_t, r, sigma) - bs_price(S, K, T - eps_t, r, sigma)) / (2 * eps_t)

        self.assertAlmostEqual(g["delta"], fd_delta, places=6)
        self.assertAlmostEqual(g["gamma"], fd_gamma, places=5)
        self.assertAlmostEqual(g["vega"], fd_vega, places=5)
        self.assertAlmostEqual(g["theta"], fd_theta, places=4)

    def test_bs_deterministic_zero_vol_limit(self) -> None:
        S, T, r, q = 100.0, 1.0, 0.05, 0.02
        dq, dr = np.exp(-q * T), np.exp(-r * T)
        for K in (80.0, 100.0, 120.0):
            c0 = bs_price(S, K, T, r, 0.0, option_type="call", q=q)
            p0 = bs_price(S, K, T, r, 0.0, option_type="put", q=q)
            expected_c = max(S * dq - K * dr, 0.0)
            expected_p = max(K * dr - S * dq, 0.0)
            self.assertAlmostEqual(c0, expected_c, places=12)
            self.assertAlmostEqual(p0, expected_p, places=12)
            self.assertAlmostEqual(c0 - p0, S * dq - K * dr, places=12)
            self.assertAlmostEqual(c0, bs_price(S, K, T, r, 1e-8, option_type="call", q=q), places=7)

            for opt in ("call", "put"):
                g0 = bs_greeks(S, K, T, r, 0.0, option_type=opt, q=q)
                self.assertEqual(g0["gamma"], 0.0)
                self.assertEqual(g0["vega"], 0.0)
                # Satisfies deterministic BSM PDE: theta + (r - q)*S*delta - r*V == 0
                pde_res = g0["theta"] + (r - q) * S * g0["delta"] - r * g0["price"]
                self.assertAlmostEqual(pde_res, 0.0, places=12)

        # ITM call (S*exp(-qT) = 98.02 > K*exp(-rT) = 95.12 at K=100)
        gc_atm = bs_greeks(S, 100.0, T, r, 0.0, option_type="call", q=q)
        self.assertAlmostEqual(gc_atm["delta"], dq, places=12)
        self.assertAlmostEqual(gc_atm["theta"], q * S * dq - r * 100.0 * dr, places=12)
        self.assertAlmostEqual(gc_atm["rho"], 100.0 * T * dr, places=12)

        # ITM put at K=120
        gp_itm = bs_greeks(S, 120.0, T, r, 0.0, option_type="put", q=q)
        self.assertAlmostEqual(gp_itm["delta"], -dq, places=12)
        self.assertAlmostEqual(gp_itm["theta"], r * 120.0 * dr - q * S * dq, places=12)
        self.assertAlmostEqual(gp_itm["rho"], -120.0 * T * dr, places=12)

        # Vectorized mix of T=0 and T>0 with sigma=0
        px_vec = bs_price(S, np.array([100.0, 100.0]), np.array([0.0, T]), r, 0.0, option_type="call", q=q)
        np.testing.assert_allclose(px_vec, [0.0, S * dq - 100.0 * dr], atol=1e-12)

    def test_heston_fourier_matches_bs_limit_and_mc_and_skew(self) -> None:
        S, K, T, r = 100.0, 100.0, 0.5, 0.03
        # Black-Scholes limit when xi -> tiny and v0 = theta = sigma^2
        sigma = 0.20
        heston_bs = heston_call_price_fourier(S, K, T, r, v0=sigma**2, kappa=2.0, theta=sigma**2, xi=1e-4, rho=0.0)
        bs_val = bs_price(S, K, T, r, sigma, option_type="call")
        self.assertAlmostEqual(heston_bs, bs_val, places=5)

        # Fourier vs Monte Carlo agreement
        fourier_px = heston_call_price_fourier(S, K, T, r, v0=0.04, kappa=2.0, theta=0.04, xi=0.5, rho=-0.7)
        mc_px, mc_se = heston_option_price_mc(
            S, K, T, r, v0=0.04, kappa=2.0, theta=0.04, xi=0.5, rho=-0.7, n_steps=150, n_paths=15000, seed=42
        )
        self.assertLess(abs(fourier_px - mc_px), 3.5 * mc_se)

        # Negative correlation produces downward-sloping implied vol skew
        smile = heston_implied_vol_smile(
            S=S, strikes=np.array([85.0, 100.0, 115.0]), T=T, r=r,
            v0=0.04, kappa=2.0, theta=0.04, xi=0.6, rho=-0.7,
        )
        self.assertGreater(smile.loc[0, "implied_vol"], smile.loc[2, "implied_vol"])

    def test_discrete_delta_hedging_odt_scaling_and_leland(self) -> None:
        # Frictionless O(dt) variance scaling
        conv = hedging_convergence_study(
            steps_list=(10, 25, 50, 100, 200), S0=100.0, K=100.0, T=0.5, r=0.03,
            sigma=0.20, n_paths=1500, cost_rate=0.0, use_leland=False, seed=42,
        )
        slope = float(np.polyfit(np.log(conv["dt"]), np.log(conv["var_pnl"]), 1)[0])
        self.assertGreater(slope, 0.80)
        self.assertLess(slope, 1.20)
        self.assertLess(abs(conv.loc[len(conv) - 1, "mean_pnl"]), 0.08)

        # With proportional costs, unadjusted BS blows up as N increases; Leland mitigates it
        bs_low_n = simulate_delta_hedging(n_steps=20, n_paths=1500, cost_rate=0.0025, use_leland=False, seed=42)
        bs_high_n = simulate_delta_hedging(n_steps=200, n_paths=1500, cost_rate=0.0025, use_leland=False, seed=42)
        lel_high_n = simulate_delta_hedging(n_steps=200, n_paths=1500, cost_rate=0.0025, use_leland=True, seed=42)

        self.assertGreater(bs_high_n["mean_tx_cost"], bs_low_n["mean_tx_cost"])
        self.assertLess(bs_high_n["mean_pnl"], bs_low_n["mean_pnl"])
        self.assertGreater(lel_high_n["hedging_vol"], 0.20)
        self.assertLess(lel_high_n["mean_tx_cost"], bs_high_n["mean_tx_cost"])
        self.assertLess(lel_high_n["rmse_pnl"], bs_high_n["rmse_pnl"])
        self.assertLess(abs(lel_high_n["mean_pnl"]), abs(bs_high_n["mean_pnl"]))

        # Leland formula monotonic in cost_rate
        self.assertGreater(leland_adjusted_volatility(0.2, 1 / 252, 0.002), 0.2)


class TestProject2OUAndKalman(unittest.TestCase):
    def test_ou_parameter_recovery_and_adf(self) -> None:
        dt = 1.0 / 252.0
        true_kappa, true_theta, true_sigma = 16.0, 3.0, 1.1
        _, ou_paths = simulate_ou_process(
            x0=true_theta, theta=true_theta, kappa=true_kappa, sigma=true_sigma,
            T=8.0, n_steps=2016, n_paths=1, seed=42,
        )
        ou = ou_paths[0]
        mle = fit_ou_mle(ou, dt=dt)
        ar1 = fit_ou_ar1(ou, dt=dt)

        self.assertAlmostEqual(mle["kappa"], ar1["kappa"], places=6)
        self.assertAlmostEqual(mle["half_life"], np.log(2.0) / mle["kappa"], places=10)
        self.assertLess(abs(mle["kappa"] - true_kappa) / true_kappa, 0.25)
        self.assertLess(abs(mle["theta"] - true_theta), 0.15)
        self.assertLess(abs(mle["sigma"] - true_sigma) / true_sigma, 0.10)

        # ADF must reject unit root on stationary OU and fail to reject on GBM log-price
        adf_ou = adf_test(ou)
        self.assertTrue(adf_ou["is_stationary_1pct"])
        self.assertTrue(adf_ou["is_stationary_5pct"])

        _, gbm = simulate_gbm(s0=100.0, mu=0.05, sigma=0.20, T=3.0, n_steps=756, n_paths=1, seed=42)
        adf_rw = adf_test(np.log(gbm[0]))
        self.assertFalse(adf_rw["is_stationary_5pct"])

    def test_kalman_beta_tracking_and_backtest(self) -> None:
        df = simulate_cointegrated_pair(
            n_steps=756, beta_0=1.2, beta_trend=0.25, beta_drift_sigma=0.001,
            kappa=45.0, spread_sigma=32.0, seed=42,
        )
        x = df["x"].to_numpy()
        y = df["y"].to_numpy()
        beta_true = df["beta_true"].to_numpy()

        train_end = 200
        ols = ols_static_hedge_ratio(x, y, train_end=train_end)
        kf = kalman_hedge_ratio(x, y, delta=5e-6, obs_var=10.0)

        # Evaluate both strictly out-of-sample on [train_end:]
        ols_rmse = float(np.sqrt(np.mean((ols["beta_series"][train_end:] - beta_true[train_end:]) ** 2)))
        kf_rmse = float(np.sqrt(np.mean((kf["beta"][train_end:] - beta_true[train_end:]) ** 2)))
        self.assertLess(kf_rmse, 0.25 * ols_rmse)

        # Backtest comparison & transaction cost accounting (strictly OOS [train_end:])
        bt_zero = backtest_pair_strategy(
            x, y, kf["beta"], kf["z_score"], entry_z=1.2, exit_z=0.2, cost_bps=0.0, warmup=train_end
        )
        bt_cost = backtest_pair_strategy(
            x, y, kf["beta"], kf["z_score"], entry_z=1.2, exit_z=0.2, cost_bps=5.0, warmup=train_end
        )
        bt_ols = backtest_pair_strategy(
            x, y, ols["beta_series"], ols["z_score"], entry_z=1.2, exit_z=0.2, cost_bps=5.0, warmup=train_end
        )

        self.assertGreater(bt_cost["total_trades"], 5)
        self.assertGreater(bt_cost["total_tx_cost"], 0.0)
        self.assertLess(bt_cost["total_return"], bt_zero["total_return"])
        self.assertGreater(bt_cost["sharpe"], 0.5)
        self.assertGreater(bt_cost["sharpe"], bt_ols["sharpe"])
        # No entry allowed when |z| >= stop_z (4.5)
        sig_ols = bt_ols["signal"]
        entries_ols = (sig_ols[1:] != 0.0) & (sig_ols[:-1] == 0.0)
        self.assertFalse(np.any(np.abs(ols["z_score"][1:][entries_ols]) >= 4.5))

    def test_pair_backtest_stop_loss_cooldown_and_p2_strict_oos(self) -> None:
        # Synthetic z-score exercising: (1) blocked initial entry beyond stop_z,
        # (2) stop-loss exit + cooldown while still outside exit_z, (3) reset on
        # |z| <= exit_z, (4) reset on zero crossing.
        z = np.array([
            0.0, -5.5, -2.0, -5.0, -5.2, -3.5, -2.0, -0.1, -2.0, 0.0,
            2.0, 5.0, 3.0, -2.0, 0.1,
        ])
        n = z.size
        x = np.full(n, 100.0)
        y = np.full(n, 100.0)
        beta = np.ones(n)
        bt = backtest_pair_strategy(
            x, y, beta, z, entry_z=1.5, exit_z=0.25, stop_z=4.5, cost_bps=5.0, warmup=0
        )
        expected_sig = np.array([
            0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0,
            -1.0, 0.0, 0.0, 1.0, 0.0,
        ])
        np.testing.assert_array_equal(bt["signal"], expected_sig)

        with self.assertRaises(ValueError):
            ols_static_hedge_ratio(x, y, train_end=1)
        with self.assertRaises(ValueError):
            ols_static_hedge_ratio(x, y, train_end=n + 1)

        # Verify Project 2 CLI runner evaluates strictly OOS on [200:]
        with contextlib.redirect_stdout(io.StringIO()):
            p2_out = p2_project.run_project(seed=42)
        np.testing.assert_array_equal(p2_out["bt_ols"]["signal"][:200], np.zeros(200))
        np.testing.assert_array_equal(p2_out["bt_kf"]["signal"][:200], np.zeros(200))
        self.assertLess(p2_out["kf_beta_rmse"], 0.25 * p2_out["ols_beta_rmse"])
        self.assertGreater(p2_out["bt_kf"]["sharpe"], p2_out["bt_ols"]["sharpe"])


class TestProject3RMTAndAlmgrenChriss(unittest.TestCase):
    def test_marchenko_pastur_and_rmt_cleaning_properties(self) -> None:
        q = 0.25
        lam_m, lam_p = marchenko_pastur_bounds(q=q, sigma2=1.0)
        self.assertAlmostEqual(lam_m, 0.25, places=12)
        self.assertAlmostEqual(lam_p, 2.25, places=12)

        grid = np.linspace(lam_m, lam_p, 5000)
        pdf = marchenko_pastur_pdf(grid, q=q, sigma2=1.0)
        area = float(np.trapezoid(pdf, grid))
        self.assertAlmostEqual(area, 1.0, places=3)

        panel = simulate_factor_panel(n_assets=50, n_obs=650, n_factors=4, seed=42)
        r_is = panel["returns"][:150]
        r_oos = panel["returns"][150:]
        true_cov = panel["true_cov"]

        rmt = rmt_clean_covariance(r_is)
        C_clean = rmt["corr"]
        n = C_clean.shape[0]

        # Exact Tr(C) = N, unit diagonal, symmetry, strict PSD, lower condition number
        self.assertAlmostEqual(float(np.trace(C_clean)), float(n), places=10)
        np.testing.assert_allclose(np.diag(C_clean), np.ones(n), atol=1e-12)
        np.testing.assert_allclose(C_clean, C_clean.T, atol=1e-12)
        self.assertGreater(float(np.min(np.linalg.eigvalsh(C_clean))), 0.0)
        self.assertLess(rmt["condition_number_clean"], rmt["condition_number_raw"])

        # Ledoit-Wolf properties
        lw = ledoit_wolf_shrinkage(r_is)
        self.assertGreaterEqual(lw["shrinkage"], 0.0)
        self.assertLessEqual(lw["shrinkage"], 1.0)
        self.assertGreater(float(np.min(np.linalg.eigvalsh(lw["cov"]))), 0.0)

        # Out-of-sample variance reduction for RMT & LW vs raw sample covariance
        w_samp = minimum_variance_weights(rmt["sample_cov"], long_only=False)
        w_rmt = minimum_variance_weights(rmt["cov"], long_only=False)
        w_lw = minimum_variance_weights(lw["cov"], long_only=False)

        eval_samp = evaluate_oos_portfolio(w_samp, r_oos, true_cov=true_cov)
        eval_rmt = evaluate_oos_portfolio(w_rmt, r_oos, true_cov=true_cov)
        eval_lw = evaluate_oos_portfolio(w_lw, r_oos, true_cov=true_cov)

        self.assertLess(eval_rmt["oos_daily_var"], eval_samp["oos_daily_var"])
        self.assertLess(eval_rmt["true_daily_var"], eval_samp["true_daily_var"])
        self.assertLess(eval_lw["oos_daily_var"], eval_samp["oos_daily_var"])

        # Turnover-penalized Markowitz reduces L1 turnover
        mu_hat = np.mean(r_is, axis=0) * 252.0
        cov_ann = rmt["cov"] * 252.0
        w_eq = np.full(n, 1.0 / n)
        w0 = markowitz_turnover_weights(mu_hat, cov_ann, w_prev=w_eq, turnover_penalty=0.0)
        w1 = markowitz_turnover_weights(mu_hat, cov_ann, w_prev=w_eq, turnover_penalty=0.05)
        self.assertAlmostEqual(float(np.sum(w1)), 1.0, places=6)
        self.assertTrue(np.all(w1 >= -1e-7))
        self.assertLess(float(np.sum(np.abs(w1 - w_eq))), float(np.sum(np.abs(w0 - w_eq))))

    def test_rmt_fit_sigma2_and_solver_feasibility_scale_invariance(self) -> None:
        # M14: Strong multi-factor panels must not cascade to 50/50 signal modes
        for idio_vol in (0.15, 0.10):
            p10 = simulate_factor_panel(
                n_assets=50, n_obs=150, n_factors=10, factor_vol=0.25, idio_vol=idio_vol, seed=42
            )
            corr10 = np.corrcoef(p10["returns"], rowvar=False)
            res10 = rmt_clip_correlation(corr10, n_obs=150, fit_sigma2=True)
            self.assertLess(res10["n_signal_modes"], 25)
            self.assertGreater(res10["sigma2_eff"], 0.05)
            self.assertAlmostEqual(float(np.trace(res10["corr_clean"])), 50.0, places=10)
            self.assertGreater(float(np.min(res10["clean_eigenvalues"])), 0.0)

        # Residual variance equals mean of the (N - K) bulk modes
        panel = simulate_factor_panel(n_assets=50, n_obs=650, n_factors=4, seed=42)
        r_is = panel["returns"][:150]
        corr4 = np.corrcoef(r_is, rowvar=False)
        rc4 = rmt_clip_correlation(corr4, n_obs=150, fit_sigma2=True)
        k_sig = rc4["n_signal_modes"]
        self.assertEqual(k_sig, 3)
        expected_sigma2 = float(np.mean(rc4["raw_eigenvalues"][k_sig:]))
        self.assertAlmostEqual(rc4["sigma2_eff"], expected_sigma2, places=10)

        # M18: Infeasible box/budget constraints raise ValueError cleanly
        for long_only in (True, False):
            for pen in (0.0, 0.05):
                with self.assertRaises(ValueError):
                    markowitz_turnover_weights(
                        np.zeros(5), np.eye(5), turnover_penalty=pen, long_only=long_only, max_weight=0.1
                    )

        # M18: Daily vs annualized scale invariance for long-only GMV & Markowitz
        cov_d = rmt_clean_covariance(r_is)["cov"]
        w_gmv_d = minimum_variance_weights(cov_d, long_only=True)
        w_gmv_a = minimum_variance_weights(cov_d * 252.0, long_only=True)
        np.testing.assert_allclose(w_gmv_d, w_gmv_a, atol=1e-7)
        self.assertAlmostEqual(float(np.sum(w_gmv_d)), 1.0, places=12)
        self.assertTrue(np.all(w_gmv_d >= 0.0))

        mu_d = np.mean(r_is, axis=0)
        w_eq = np.full(50, 1.0 / 50.0)
        for pen_d in (0.0, 0.05 / 252.0):
            w_d = markowitz_turnover_weights(mu_d, cov_d, risk_aversion=5.0, w_prev=w_eq, turnover_penalty=pen_d)
            w_a = markowitz_turnover_weights(
                mu_d * 252.0, cov_d * 252.0, risk_aversion=5.0, w_prev=w_eq, turnover_penalty=pen_d * 252.0
            )
            np.testing.assert_allclose(w_d, w_a, atol=1e-6)

        # Infeasible w_prev outside max_weight still converges to a feasible portfolio
        w_bad_prev = np.zeros(5)
        w_bad_prev[0] = 1.0
        w_feas = markowitz_turnover_weights(
            np.linspace(0.01, 0.05, 5), np.eye(5) * 0.04, w_prev=w_bad_prev, turnover_penalty=0.01, max_weight=0.3
        )
        self.assertAlmostEqual(float(np.sum(w_feas)), 1.0, places=6)
        self.assertTrue(np.all(w_feas >= -1e-6))
        self.assertTrue(np.all(w_feas <= 0.3 + 1e-6))

    def test_almgren_chriss_boundaries_twap_frontier_and_mc(self) -> None:
        X, T, sigma, eta, gamma = 100_000.0, 1.0, 0.95, 2.5e-6, 2.5e-7
        t_grid = np.linspace(0.0, T, 51)

        # Boundary conditions and monotonicity for positive risk aversion
        x_traj = optimal_trajectory(t_grid, X=X, T=T, sigma=sigma, eta=eta, risk_aversion=1e-5)
        self.assertAlmostEqual(float(x_traj[0]), X, places=6)
        self.assertAlmostEqual(float(x_traj[-1]), 0.0, places=6)
        self.assertTrue(np.all(np.diff(x_traj) <= 0.0))

        sched = discrete_trade_schedule(X=X, T=T, n_steps=50, sigma=sigma, eta=eta, risk_aversion=1e-5)
        self.assertAlmostEqual(float(np.sum(sched["trades"])), X, places=6)

        # TWAP limit as risk_aversion -> 0
        twap_expected = X * (1.0 - t_grid / T)
        x_zero = optimal_trajectory(t_grid, X=X, T=T, sigma=sigma, eta=eta, risk_aversion=0.0)
        x_tiny = optimal_trajectory(t_grid, X=X, T=T, sigma=sigma, eta=eta, risk_aversion=1e-16)
        np.testing.assert_allclose(x_zero, twap_expected, atol=1e-6)
        np.testing.assert_allclose(x_tiny, twap_expected, atol=1e-4)

        rate_zero = optimal_trading_rate(t_grid, X=X, T=T, sigma=sigma, eta=eta, risk_aversion=0.0)
        np.testing.assert_allclose(rate_zero, np.full_like(t_grid, X / T), atol=1e-6)

        m_twap = implementation_shortfall_moments(X=X, T=T, sigma=sigma, eta=eta, gamma=gamma, risk_aversion=0.0)
        self.assertAlmostEqual(m_twap["expected_is"], 0.5 * gamma * X**2 + eta * X**2 / T, places=4)
        self.assertAlmostEqual(m_twap["var_is"], (sigma**2) * (X**2) * T / 3.0, places=2)

        # Efficient frontier monotonicity
        frontier = efficient_execution_frontier(
            X=X, T=T, sigma=sigma, eta=eta, gamma=gamma,
            lambdas=np.array([0.0, 1e-7, 1e-6, 1e-5, 1e-4]),
        )
        self.assertTrue(np.all(np.diff(frontier["expected_is"].to_numpy()) >= -1e-9))
        self.assertTrue(np.all(np.diff(frontier["std_is"].to_numpy()) <= 1e-9))

        # Monte Carlo verification against analytical moments
        lam = 5e-6
        m = implementation_shortfall_moments(X=X, T=T, sigma=sigma, eta=eta, gamma=gamma, risk_aversion=lam)
        mc = simulate_execution_is(
            X=X, T=T, n_steps=100, sigma=sigma, eta=eta, gamma=gamma, risk_aversion=lam, n_paths=4000, seed=42
        )
        self.assertLess(abs(mc["mc_expected_is"] - m["expected_is"]) / m["std_is"], 0.15)
        self.assertLess(abs(mc["mc_std_is"] - m["std_is"]) / m["std_is"], 0.08)


class TestMiniProjectExercisesAndSolutions(unittest.TestCase):
    def test_exercise_stubs_raise_and_solutions_run(self) -> None:
        with self.assertRaises(NotImplementedError):
            p1_ex.bs_call_put_price(100, 100, 0.5, 0.03, 0.2)
        with self.assertRaises(NotImplementedError):
            p2_ex.calibrate_ou_mle(np.linspace(0, 1, 10))
        with self.assertRaises(NotImplementedError):
            p3_ex.clean_correlation_rmt(np.eye(3), 50)

        # Quick smoke verification of solutions facades
        self.assertGreater(p1_sol.bs_call_put_price(100, 100, 0.5, 0.03, 0.2), 0.0)
        _, ou = simulate_ou_process(n_steps=200, seed=42)
        self.assertGreater(p2_sol.calibrate_ou_mle(ou[0])["kappa"], 0.0)
        res_rmt = p3_sol.clean_correlation_rmt(np.eye(5), 50)
        self.assertAlmostEqual(float(np.trace(res_rmt["corr_clean"])), 5.0, places=10)


if __name__ == "__main__":
    unittest.main()
