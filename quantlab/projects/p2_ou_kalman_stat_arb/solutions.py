"""Reference solutions for Project 2: Ornstein-Uhlenbeck & 2D Kalman Stat-Arb."""

from __future__ import annotations

import numpy as np

from quantlab.core.cointegration_kalman import (
    adf_test,
    backtest_pair_strategy,
    fit_ou_mle,
    kalman_hedge_ratio,
)


def calibrate_ou_mle(series: np.ndarray, dt: float = 1.0 / 252.0) -> dict[str, float]:
    """Reference solution for Exercise 2.1."""
    return fit_ou_mle(series=series, dt=dt)


def augmented_dickey_fuller(
    series: np.ndarray,
    max_lags: int | None = None,
    trend: str = "c",
) -> dict[str, object]:
    """Reference solution for Exercise 2.2."""
    return adf_test(series=series, max_lags=max_lags, trend=trend)


def track_kalman_hedge_ratio(
    x: np.ndarray,
    y: np.ndarray,
    delta: float = 1e-4,
    obs_var: float = 1.0,
) -> dict[str, np.ndarray]:
    """Reference solution for Exercise 2.3."""
    return kalman_hedge_ratio(x=x, y=y, delta=delta, obs_var=obs_var)


def run_dollar_neutral_backtest(
    x: np.ndarray,
    y: np.ndarray,
    beta: np.ndarray,
    z_score: np.ndarray,
    entry_z: float = 1.5,
    exit_z: float = 0.25,
    cost_bps: float = 5.0,
) -> dict[str, object]:
    """Reference solution for Exercise 2.4."""
    return backtest_pair_strategy(
        x=x,
        y=y,
        beta=beta,
        z_score=z_score,
        entry_z=entry_z,
        exit_z=exit_z,
        cost_bps=cost_bps,
    )
