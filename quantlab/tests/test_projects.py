"""Comprehensive unittest suite for QuantPath data, core modules, and 3 mini-projects."""

from __future__ import annotations

import unittest

import numpy as np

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

        ols = ols_static_hedge_ratio(x, y, train_end=200)
        kf = kalman_hedge_ratio(x, y, delta=5e-6, obs_var=10.0)

        warmup = 40
        ols_rmse = float(np.sqrt(np.mean((ols["beta_series"][warmup:] - beta_true[warmup:]) ** 2)))
        kf_rmse = float(np.sqrt(np.mean((kf["beta"][warmup:] - beta_true[warmup:]) ** 2)))
        self.assertLess(kf_rmse, 0.25 * ols_rmse)

        # Backtest comparison & transaction cost accounting
        bt_zero = backtest_pair_strategy(x, y, kf["beta"], kf["z_score"], entry_z=1.2, exit_z=0.2, cost_bps=0.0)
        bt_cost = backtest_pair_strategy(x, y, kf["beta"], kf["z_score"], entry_z=1.2, exit_z=0.2, cost_bps=5.0)
        bt_ols = backtest_pair_strategy(x, y, ols["beta_series"], ols["z_score"], entry_z=1.2, exit_z=0.2, cost_bps=5.0)

        self.assertGreater(bt_cost["total_trades"], 5)
        self.assertGreater(bt_cost["total_tx_cost"], 0.0)
        self.assertLess(bt_cost["total_return"], bt_zero["total_return"])
        self.assertGreater(bt_cost["sharpe"], 0.5)
        self.assertGreater(bt_cost["sharpe"], bt_ols["sharpe"])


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
