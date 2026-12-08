"""Runnable CLI experiment for Project 2: OU Calibration & 2D Kalman Stat-Arb.

Run with:
    python -m quantlab.projects.p2_ou_kalman_stat_arb.project
"""

from __future__ import annotations

import numpy as np

from quantlab.core.cointegration_kalman import backtest_pair_strategy, ols_static_hedge_ratio
from quantlab.data.synthetic_market import (
    simulate_cointegrated_pair,
    simulate_gbm,
    simulate_ou_process,
)
from quantlab.projects.p2_ou_kalman_stat_arb import solutions


def run_project(seed: int = 42) -> dict[str, object]:
    """Execute Project 2 experiments and print formatted diagnostics tables."""
    print("=" * 78)
    print("PROJECT 2: ORNSTEIN-UHLENBECK MEAN REVERSION & 2D KALMAN STAT-ARB")
    print("=" * 78)

    # 1. Exact OU MLE Parameter Recovery & Half-Life
    dt = 1.0 / 252.0
    true_kappa, true_theta, true_sigma = 15.0, 2.5, 1.2
    true_hl_days = (np.log(2.0) / true_kappa) * 252.0
    _, ou_paths = simulate_ou_process(
        x0=true_theta, theta=true_theta, kappa=true_kappa, sigma=true_sigma,
        T=6.0, n_steps=1512, n_paths=1, seed=seed,
    )
    ou_series = ou_paths[0]
    ou_fit = solutions.calibrate_ou_mle(ou_series, dt=dt)

    print("\n[1] Exact Ornstein-Uhlenbeck MLE Parameter Recovery (T=6 yr, daily)")
    print("-" * 78)
    print(f"{'Parameter':<26} | {'True Value':>16} | {'MLE Estimate':>16}")
    print("-" * 78)
    print(f"{'kappa (mean reversion)':<26} | {true_kappa:>16.3f} | {ou_fit['kappa']:>16.3f}")
    print(f"{'theta (equilibrium)':<26} | {true_theta:>16.3f} | {ou_fit['theta']:>16.3f}")
    print(f"{'sigma (diffusion)':<26} | {true_sigma:>16.3f} | {ou_fit['sigma']:>16.3f}")
    print(f"{'half-life (days)':<26} | {true_hl_days:>16.2f} | {ou_fit['half_life'] * 252.0:>16.2f}")

    # 2. From-scratch ADF Stationarity Test: OU vs Random Walk
    _, gbm_paths = simulate_gbm(s0=100.0, mu=0.05, sigma=0.20, T=3.0, n_steps=756, n_paths=1, seed=seed)
    adf_ou = solutions.augmented_dickey_fuller(ou_series)
    adf_rw = solutions.augmented_dickey_fuller(np.log(gbm_paths[0]))

    print("\n[2] From-Scratch Augmented Dickey-Fuller Unit-Root Test")
    print("-" * 78)
    print(f"{'Series':<24} | {'ADF Stat':>10} | {'CV (5%)':>10} | {'Lags':>6} | {'Stationary?':>12}")
    print("-" * 78)
    print(
        f"{'OU Spread':<24} | {adf_ou['adf_stat']:>10.3f} | {adf_ou['critical_values']['5%']:>10.3f} | "
        f"{adf_ou['lags_used']:>6d} | {str(adf_ou['is_stationary_5pct']):>12}"
    )
    print(
        f"{'Log-GBM Random Walk':<24} | {adf_rw['adf_stat']:>10.3f} | {adf_rw['critical_values']['5%']:>10.3f} | "
        f"{adf_rw['lags_used']:>6d} | {str(adf_rw['is_stationary_5pct']):>12}"
    )

    # 3. Drifting Hedge Ratio: Static OLS vs Online 2D Kalman Filter
    pair_df = simulate_cointegrated_pair(
        n_steps=756, dt=dt, beta_0=1.2, beta_trend=0.25, beta_drift_sigma=0.001,
        kappa=45.0, spread_sigma=32.0, seed=seed,
    )
    x = pair_df["x"].to_numpy()
    y = pair_df["y"].to_numpy()
    beta_true = pair_df["beta_true"].to_numpy()

    train_split = 200
    ols_res = ols_static_hedge_ratio(x, y, train_end=train_split)
    kf_res = solutions.track_kalman_hedge_ratio(x, y, delta=5e-6, obs_var=10.0)

    # Evaluate both models strictly out-of-sample on [train_split:] so static OLS
    # is never scored on its own training bars [0:train_split].
    ols_beta_rmse = float(
        np.sqrt(np.mean((ols_res["beta_series"][train_split:] - beta_true[train_split:]) ** 2))
    )
    kf_beta_rmse = float(
        np.sqrt(np.mean((kf_res["beta"][train_split:] - beta_true[train_split:]) ** 2))
    )

    print(f"\n[3] Dynamic Hedge Ratio Tracking (OOS bars [{train_split}:{len(x)}], beta_t drift + wave)")
    print("-" * 78)
    print(f"Static OLS beta (fit on first {train_split} bars): {ols_res['beta']:.4f} | OOS RMSE vs beta_t: {ols_beta_rmse:.4f}")
    print(f"Online 2D Kalman Filter final beta:       {kf_res['beta'][-1]:.4f} | OOS RMSE vs beta_t: {kf_beta_rmse:.4f}")
    print(f"Tracking Error Reduction: {(1.0 - kf_beta_rmse / ols_beta_rmse) * 100.0:.1f}%")

    # 4. Beta/Spread-Neutral (Unit Gross Notional) Backtest — Strictly OOS [train_split:]
    bt_ols = backtest_pair_strategy(
        x=x, y=y, beta=ols_res["beta_series"], z_score=ols_res["z_score"],
        entry_z=1.2, exit_z=0.2, cost_bps=5.0, warmup=train_split,
    )
    bt_kf = backtest_pair_strategy(
        x=x, y=y, beta=kf_res["beta"], z_score=kf_res["z_score"],
        entry_z=1.2, exit_z=0.2, cost_bps=5.0, warmup=train_split,
    )

    print(f"\n[4] Beta/Spread-Neutral Pair Backtest (OOS [{train_split}:{len(x)}], 5 bps Bid-Ask Costs)")
    print("-" * 78)
    print(f"{'Metric':<28} | {'Static OLS':>20} | {'2D Kalman Filter':>20}")
    print("-" * 78)
    print(f"{'Total Net Return (%)':<28} | {100.0 * bt_ols['total_return']:>19.2f}% | {100.0 * bt_kf['total_return']:>19.2f}%")
    print(f"{'Annualized Return (%)':<28} | {100.0 * bt_ols['ann_return']:>19.2f}% | {100.0 * bt_kf['ann_return']:>19.2f}%")
    print(f"{'Annualized Vol (%)':<28} | {100.0 * bt_ols['ann_vol']:>19.2f}% | {100.0 * bt_kf['ann_vol']:>19.2f}%")
    print(f"{'Net Sharpe Ratio':<28} | {bt_ols['sharpe']:>20.2f} | {bt_kf['sharpe']:>20.2f}")
    print(f"{'Max Drawdown (%)':<28} | {100.0 * bt_ols['max_drawdown']:>19.2f}% | {100.0 * bt_kf['max_drawdown']:>19.2f}%")
    print(f"{'Total Trades':<28} | {bt_ols['total_trades']:>20d} | {bt_kf['total_trades']:>20d}")
    print(f"{'Total Tx Costs (bps)':<28} | {1e4 * bt_ols['total_tx_cost']:>20.1f} | {1e4 * bt_kf['total_tx_cost']:>20.1f}")
    print("=" * 78)

    return {
        "ou_fit": ou_fit,
        "adf_ou": adf_ou,
        "adf_rw": adf_rw,
        "ols_beta_rmse": ols_beta_rmse,
        "kf_beta_rmse": kf_beta_rmse,
        "bt_ols": bt_ols,
        "bt_kf": bt_kf,
    }


if __name__ == "__main__":
    run_project()
