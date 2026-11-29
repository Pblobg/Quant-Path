"""Student exercises for Project 2: Ornstein-Uhlenbeck & 2D Kalman Stat-Arb.

Replace each ``raise NotImplementedError(...)`` with your implementation and
cross-check against ``solutions.py``.
"""

from __future__ import annotations

import numpy as np


def calibrate_ou_mle(series: np.ndarray, dt: float = 1.0 / 252.0) -> dict[str, float]:
    """Exercise 2.1: Exact discrete-time MLE calibration of an Ornstein-Uhlenbeck process.

    Physics bridge
    --------------
    The overdamped Langevin equation ``dX_t = kappa*(theta - X_t)dt + sigma*dW_t``
    has exact discrete AR(1) transition ``X_{t+1} = c + phi * X_t + eps_t`` where:
        phi   = exp(-kappa * dt)
        c     = theta * (1 - phi)
        Var(eps_t) = sigma^2 * (1 - phi^2) / (2 * kappa)

    Invert ``(phi, c, Var(eps))`` to return ``kappa``, ``theta``, ``sigma``,
    and the mean-reversion half-life ``half_life = ln(2) / kappa``.
    """
    raise NotImplementedError("Exercise 2.1: Implement exact OU MLE calibration.")


def augmented_dickey_fuller(
    series: np.ndarray,
    max_lags: int | None = None,
    trend: str = "c",
) -> dict[str, object]:
    """Exercise 2.2: From-scratch Augmented Dickey-Fuller (ADF) unit-root test.

    Regress ``dY_t = alpha + gamma * Y_{t-1} + sum_{i=1}^p delta_i * dY_{t-i} + eps_t``,
    select lag ``p`` via AIC, compute ``t_stat = gamma_hat / SE(gamma_hat)``, and
    compare against MacKinnon critical values (1%, 5%, 10%).
    """
    raise NotImplementedError("Exercise 2.2: Implement from-scratch ADF unit-root test.")


def track_kalman_hedge_ratio(
    x: np.ndarray,
    y: np.ndarray,
    delta: float = 1e-4,
    obs_var: float = 1.0,
) -> dict[str, np.ndarray]:
    """Exercise 2.3: Online 2D Linear Kalman Filter for dynamic state ``[alpha_t, beta_t]^T``.

    Equations at step ``t``:
        Predict:    P_{t|t-1} = P_{t-1|t-1} + Q,    Q = (delta / (1 - delta)) * I_2
        Observe:    H_t = [1, x_t],  e_t = y_t - H_t @ theta_{t-1|t-1}
                    F_t = H_t @ P_{t|t-1} @ H_t^T + R,  z_t = e_t / sqrt(F_t)
        Gain:       K_t = P_{t|t-1} @ H_t^T / F_t
        Update:     theta_{t|t} = theta_{t-1|t-1} + K_t * e_t
                    P_{t|t} = (I - K_t H_t) P_{t|t-1} (I - K_t H_t)^T + K_t R K_t^T

    Return a dict containing ``alpha``, ``beta``, ``innovation``, ``innovation_var``,
    and ``z_score``.
    """
    raise NotImplementedError("Exercise 2.3: Implement 2D Linear Kalman Filter.")


def run_dollar_neutral_backtest(
    x: np.ndarray,
    y: np.ndarray,
    beta: np.ndarray,
    z_score: np.ndarray,
    entry_z: float = 1.5,
    exit_z: float = 0.25,
    cost_bps: float = 5.0,
) -> dict[str, object]:
    """Exercise 2.4: Causal dollar-neutral spread backtester net of bid-ask costs.

    Hint: Position decided at close ``t`` earns return from ``t`` to ``t + 1``.
    Normalize gross notional ``|h_y * y_t| + |h_x * x_t| = 1`` when active and
    deduct ``(cost_bps * 1e-4) * turnover_t`` on every rebalance.
    """
    raise NotImplementedError("Exercise 2.4: Implement dollar-neutral pair backtester.")
