"""Runnable CLI experiment for Project 1: Delta-Hedging & Stochastic Volatility.

Run with:
    python -m quantlab.projects.p1_delta_hedging_vol.project
"""

from __future__ import annotations

import numpy as np

from quantlab.core.hedging import bs_greeks, hedging_convergence_study
from quantlab.core.stochastic import log_returns, stylized_facts_report
from quantlab.data.synthetic_market import simulate_garch_student_t, simulate_gbm
from quantlab.projects.p1_delta_hedging_vol import solutions


def run_project(n_paths: int = 2000, seed: int = 42) -> dict[str, object]:
    """Execute Project 1 experiments and print formatted diagnostics tables."""
    print("=" * 78)
    print("PROJECT 1: BLACK-SCHOLES DIFFUSION, HESTON SMILE & DISCRETE DELTA-HEDGING")
    print("=" * 78)

    # 1. Empirical stylized facts: GBM vs GARCH(1,1)-t
    _, gbm_paths = simulate_gbm(s0=100.0, mu=0.07, sigma=0.18, T=10.0, n_steps=2500, n_paths=1, seed=seed)
    gbm_ret = log_returns(gbm_paths[0])
    garch_sim = simulate_garch_student_t(n_steps=2500, df=5.0, gamma=0.08, seed=seed)
    garch_ret = garch_sim["returns"]

    sf_gbm = stylized_facts_report(gbm_ret)
    sf_garch = stylized_facts_report(garch_ret)

    print("\n[1] Stylized Facts: Gaussian GBM vs Heavy-Tailed GARCH(1,1)-t (N=2500)")
    print("-" * 78)
    print(f"{'Diagnostic':<32} | {'GBM (Gaussian)':>18} | {'GARCH(1,1)-t':>18}")
    print("-" * 78)
    print(f"{'Excess Kurtosis':<32} | {sf_gbm['excess_kurtosis']:>18.3f} | {sf_garch['excess_kurtosis']:>18.3f}")
    print(f"{'Student-t Tail Exponent (nu)':<32} | {sf_gbm['student_t_nu']:>18.2f} | {sf_garch['student_t_nu']:>18.2f}")
    print(f"{'Mean Return ACF (lags 1..10)':<32} | {sf_gbm['mean_ret_acf_1_10']:>18.4f} | {sf_garch['mean_ret_acf_1_10']:>18.4f}")
    print(f"{'Mean |Return| ACF (lags 1..10)':<32} | {sf_gbm['mean_abs_acf_1_10']:>18.4f} | {sf_garch['mean_abs_acf_1_10']:>18.4f}")
    print(f"{'Mean Leverage Corr (lags 1..5)':<32} | {sf_gbm['mean_leverage_1_5']:>18.4f} | {sf_garch['mean_leverage_1_5']:>18.4f}")

    # 2. Black-Scholes Greeks, Put-Call Parity & Heston Implied Volatility Smile
    S0, K_atm, T, r, sigma = 100.0, 100.0, 0.5, 0.03, 0.20
    call_g = bs_greeks(S0, K_atm, T, r, sigma, option_type="call")
    put_g = bs_greeks(S0, K_atm, T, r, sigma, option_type="put")
    parity_err = abs((call_g["price"] - put_g["price"]) - (S0 - K_atm * np.exp(-r * T)))

    print("\n[2] Black-Scholes ATM Call/Put Greeks & Put-Call Parity Check")
    print("-" * 78)
    print(
        f"Call={call_g['price']:.4f}, Put={put_g['price']:.4f}, "
        f"Delta_C={call_g['delta']:.4f}, Gamma={call_g['gamma']:.5f}, "
        f"Vega={call_g['vega']:.4f}, Parity Err={parity_err:.2e}"
    )

    strikes = np.array([80.0, 90.0, 95.0, 100.0, 105.0, 110.0, 120.0])
    smile_df = solutions.compute_heston_smile(
        S=S0, strikes=strikes, T=T, r=r, v0=0.04, kappa=2.0, theta=0.04, xi=0.60, rho=-0.70
    )
    print("\n[3] Heston Stochastic Volatility Smile (rho=-0.70, xi=0.60, Fourier Inversion)")
    print("-" * 78)
    print(f"{'Strike':>10} | {'K / S0':>10} | {'Heston Call':>14} | {'Implied Vol (%)':>16}")
    print("-" * 78)
    for row in smile_df.itertuples(index=False):
        print(f"{row.strike:>10.1f} | {row.moneyness:>10.2f} | {row.call_price:>14.4f} | {100.0 * row.implied_vol:>15.2f}%")

    # 3. Frictionless Discrete Delta-Hedging: O(dt) Variance Scaling
    steps = (10, 25, 50, 100, 250)
    conv_zero = hedging_convergence_study(
        steps_list=steps, S0=S0, K=K_atm, T=T, r=r, sigma=sigma, n_paths=n_paths, cost_rate=0.0, seed=seed
    )
    slope_var_dt = float(np.polyfit(np.log(conv_zero["dt"]), np.log(conv_zero["var_pnl"]), 1)[0])

    print("\n[4] Frictionless Discrete Delta-Hedging Convergence (Var[PnL] ~ O(dt))")
    print("-" * 78)
    print(f"{'Steps (N)':>10} | {'dt (yr)':>10} | {'Mean PnL':>12} | {'Std PnL':>12} | {'Var PnL':>12}")
    print("-" * 78)
    for row in conv_zero.itertuples(index=False):
        print(
            f"{row.n_steps:>10d} | {row.dt:>10.5f} | {row.mean_pnl:>12.4f} | "
            f"{row.std_pnl:>12.4f} | {row.var_pnl:>12.5f}"
        )
    print(f"Estimated log-log scaling exponent d(log Var)/d(log dt) = {slope_var_dt:.3f} (theory: 1.000)")

    # 4. Proportional Transaction Costs (25 bps one-way): Naive BS vs Leland Modified Vol
    cost_rate = 0.0025
    conv_bs_cost = hedging_convergence_study(
        steps_list=steps, S0=S0, K=K_atm, T=T, r=r, sigma=sigma, n_paths=n_paths,
        cost_rate=cost_rate, use_leland=False, seed=seed,
    )
    conv_leland = hedging_convergence_study(
        steps_list=steps, S0=S0, K=K_atm, T=T, r=r, sigma=sigma, n_paths=n_paths,
        cost_rate=cost_rate, use_leland=True, seed=seed,
    )

    print("\n[5] Transaction Cost Blowup (25 bps one-way): Standard BS vs Leland Adjustment")
    print("-" * 78)
    print(
        f"{'N':>5} | {'BS Mean':>9} | {'BS RMSE':>9} | {'BS Cost':>8} | "
        f"{'Lel Vol':>8} | {'Lel Mean':>9} | {'Lel RMSE':>9} | {'Lel Cost':>8}"
    )
    print("-" * 78)
    for b_row, l_row in zip(conv_bs_cost.itertuples(index=False), conv_leland.itertuples(index=False)):
        print(
            f"{b_row.n_steps:>5d} | {b_row.mean_pnl:>9.4f} | {b_row.rmse_pnl:>9.4f} | {b_row.mean_tx_cost:>8.4f} | "
            f"{l_row.hedging_vol:>8.4f} | {l_row.mean_pnl:>9.4f} | {l_row.rmse_pnl:>9.4f} | {l_row.mean_tx_cost:>8.4f}"
        )
    print("=" * 78)

    return {
        "stylized_facts_gbm": sf_gbm,
        "stylized_facts_garch": sf_garch,
        "parity_err": parity_err,
        "smile_df": smile_df,
        "conv_zero": conv_zero,
        "var_dt_slope": slope_var_dt,
        "conv_bs_cost": conv_bs_cost,
        "conv_leland": conv_leland,
    }


if __name__ == "__main__":
    run_project()
