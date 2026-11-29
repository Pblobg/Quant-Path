"""Runnable CLI experiment for Project 3: RMT Portfolio & Almgren-Chriss Execution.

Run with:
    python -m quantlab.projects.p3_rmt_portfolio.project
"""

from __future__ import annotations

import numpy as np

from quantlab.core.execution_almgren_chriss import simulate_execution_is
from quantlab.core.rmt_covariance import (
    evaluate_oos_portfolio,
    markowitz_turnover_weights,
    minimum_variance_weights,
    rmt_clean_covariance,
)
from quantlab.data.synthetic_market import simulate_factor_panel
from quantlab.projects.p3_rmt_portfolio import solutions


def run_project(seed: int = 42) -> dict[str, object]:
    """Execute Project 3 experiments and print formatted diagnostics tables."""
    print("=" * 78)
    print("PROJECT 3: RMT COVARIANCE CLEANING, PORTFOLIO OPT & ALMGREN-CHRISS EXECUTION")
    print("=" * 78)

    # 1. Multi-factor equity panel: In-sample (T_is=150) vs Out-of-sample (T_oos=500), N=50
    n_assets, t_is, t_oos = 50, 150, 500
    panel = simulate_factor_panel(
        n_assets=n_assets, n_obs=t_is + t_oos, n_factors=4,
        factor_vol=0.18, idio_vol=0.25, seed=seed,
    )
    r_is = panel["returns"][:t_is]
    r_oos = panel["returns"][t_is:]
    true_cov = panel["true_cov"]

    rmt_res = rmt_clean_covariance(r_is)
    lw_res = solutions.shrink_ledoit_wolf(r_is)
    sample_cov = rmt_res["sample_cov"]

    print(f"\n[1] Marchenko-Pastur Eigenvalue Diagnostics (N={n_assets}, T_is={t_is}, q={n_assets / t_is:.3f})")
    print("-" * 78)
    print(f"MP Bulk Edges:         [lambda_-={rmt_res['lambda_minus']:.3f}, lambda_+={rmt_res['lambda_plus']:.3f}]")
    print(f"Signal Modes > lam_+:  {rmt_res['n_signal_modes']} (true factor count: 4)")
    print(f"Trace(C_clean):        {np.trace(rmt_res['corr']):.6f} (exact target: {n_assets:.6f})")
    print(f"Max |diag(C_clean)-1|: {np.max(np.abs(np.diag(rmt_res['corr']) - 1.0)):.2e}")
    print(f"Condition Number:      Sample={rmt_res['condition_number_raw']:.1f} | "
          f"RMT={rmt_res['condition_number_clean']:.1f} | LW={lw_res['condition_number']:.1f} "
          f"(shrinkage={lw_res['shrinkage']:.3f})")

    # 2. Out-of-Sample Global Minimum Variance Portfolio Comparison (Unconstrained GMV)
    w_sample = minimum_variance_weights(sample_cov, long_only=False)
    w_rmt = minimum_variance_weights(rmt_res["cov"], long_only=False)
    w_lw = minimum_variance_weights(lw_res["cov"], long_only=False)
    w_oracle = minimum_variance_weights(true_cov, long_only=False)

    evals = {
        "Sample Cov": evaluate_oos_portfolio(w_sample, r_oos, true_cov=true_cov),
        "RMT Clipped": evaluate_oos_portfolio(w_rmt, r_oos, true_cov=true_cov),
        "Ledoit-Wolf": evaluate_oos_portfolio(w_lw, r_oos, true_cov=true_cov),
        "Oracle True": evaluate_oos_portfolio(w_oracle, r_oos, true_cov=true_cov),
    }

    print("\n[2] Out-of-Sample GMV Portfolio Risk Comparison (T_oos=500 days)")
    print("-" * 78)
    print(f"{'Estimator':<16} | {'OOS Vol (%)':>12} | {'True Vol (%)':>13} | {'Gross Lev':>10} | {'OOS Sharpe':>11}")
    print("-" * 78)
    for name, m in evals.items():
        print(
            f"{name:<16} | {100.0 * m['oos_ann_vol']:>11.2f}% | {100.0 * m['true_ann_vol']:>12.2f}% | "
            f"{m['gross_leverage']:>10.2f} | {m['oos_sharpe']:>11.2f}"
        )

    # 3. Turnover-Penalized Markowitz on RMT-Cleaned Covariance
    mu_hat = np.mean(r_is, axis=0) * 252.0
    cov_ann = rmt_res["cov"] * 252.0
    w_eq = np.full(n_assets, 1.0 / n_assets)
    w_no_pen = markowitz_turnover_weights(mu_hat, cov_ann, risk_aversion=5.0, w_prev=w_eq, turnover_penalty=0.0)
    w_pen = markowitz_turnover_weights(mu_hat, cov_ann, risk_aversion=5.0, w_prev=w_eq, turnover_penalty=0.05)
    to_no_pen = float(np.sum(np.abs(w_no_pen - w_eq)))
    to_pen = float(np.sum(np.abs(w_pen - w_eq)))

    print("\n[3] Turnover-Penalized Long-Only Markowitz (from Equal-Weight Initial Portfolio)")
    print("-" * 78)
    print(f"No Turnover Penalty (pen=0.00): L1 Turnover = {to_no_pen:.3f} | Max Weight = {np.max(w_no_pen):.3f}")
    print(f"L1 Penalty          (pen=0.05): L1 Turnover = {to_pen:.3f} | Max Weight = {np.max(w_pen):.3f}")

    # 4. Almgren-Chriss Optimal Liquidation Frontier & Monte Carlo Check
    X, T, sigma_px, eta, gamma = 100_000.0, 1.0, 0.95, 2.5e-6, 2.5e-7
    lambdas = np.array([0.0, 1e-7, 1e-6, 5e-6, 2e-5, 1e-4])
    frontier_df = solutions.build_execution_frontier(
        X=X, T=T, sigma=sigma_px, eta=eta, gamma=gamma, lambdas=lambdas
    )

    print("\n[4] Almgren-Chriss Optimal Liquidation Frontier (X=100,000 sh, T=1.0 day)")
    print("-" * 78)
    print(f"{'Risk Aversion':>14} | {'kappa':>10} | {'E[IS] ($)':>13} | {'Std[IS] ($)':>13} | {'Temp Cost ($)':>14}")
    print("-" * 78)
    for row in frontier_df.itertuples(index=False):
        print(
            f"{row.risk_aversion:>14.1e} | {row.kappa:>10.3f} | {row.expected_is:>13.2f} | "
            f"{row.std_is:>13.2f} | {row.temporary_cost:>14.2f}"
        )

    mc_check = simulate_execution_is(
        X=X, T=T, n_steps=50, sigma=sigma_px, eta=eta, gamma=gamma, risk_aversion=5e-6, n_paths=3000, seed=seed
    )
    analytic = solutions.almgren_chriss_schedule(
        X=X, T=T, n_steps=50, sigma=sigma_px, eta=eta, gamma=gamma, risk_aversion=5e-6
    )
    print(
        f"\nMC Verification (lambda=5e-6, 3000 paths): "
        f"Analytical E[IS]=${analytic['expected_is']:.2f}, Std=${analytic['std_is']:.2f} | "
        f"MC E[IS]=${mc_check['mc_expected_is']:.2f}, Std=${mc_check['mc_std_is']:.2f}"
    )
    print("=" * 78)

    return {
        "rmt_res": rmt_res,
        "lw_res": lw_res,
        "evals": evals,
        "to_no_pen": to_no_pen,
        "to_pen": to_pen,
        "frontier_df": frontier_df,
        "mc_check": mc_check,
        "analytic": analytic,
    }


if __name__ == "__main__":
    run_project()
