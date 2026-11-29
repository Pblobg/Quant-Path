"""Almgren-Chriss (2000) optimal liquidation and execution frontier.

Physics-to-quant bridge
-----------------------
Optimal execution minimizes a mean-variance action functional over remaining
inventory ``x(t)`` with boundary conditions ``x(0) = X`` and ``x(T) = 0``:
    ``J[x] = 1/2 gamma X^2 + integral_0^T [ eta * x_dot(t)^2 + lambda * sigma^2 * x(t)^2 ] dt``
This is mathematically identical to a 1D classical particle in an inverted
harmonic potential (Euclidean harmonic oscillator). Its Euler-Lagrange equation
    ``x_ddot(t) = kappa^2 * x(t),   kappa = sqrt(lambda * sigma^2 / eta)``
yields the exact hyperbolic-sine liquidation trajectory
    ``x(t) = X * sinh(kappa * (T - t)) / sinh(kappa * T)``
which smoothly reduces to constant-velocity TWAP ``x(t) = X (1 - t / T)`` as
risk aversion ``lambda -> 0``.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd


@dataclass(frozen=True)
class AlmgrenChrissParams:
    """Parameters for the continuous-time Almgren-Chriss liquidation model."""

    total_shares: float = 100_000.0
    horizon: float = 1.0  # days (or years, consistent with sigma)
    sigma: float = 0.95  # price volatility per sqrt(time_unit) in $/share
    eta: float = 2.5e-6  # temporary impact coefficient ($ / (share / time_unit))
    gamma: float = 2.5e-7  # permanent impact coefficient ($ / share)
    risk_aversion: float = 1e-6  # CARA risk aversion lambda


def compute_kappa(risk_aversion: float, sigma: float, eta: float) -> float:
    """Compute urgency / inverse decay timescale ``kappa = sqrt(lambda * sigma^2 / eta)``."""
    if risk_aversion < 0.0:
        raise ValueError("risk_aversion must be non-negative.")
    if eta <= 0.0:
        raise ValueError("Temporary impact parameter `eta` must be strictly positive.")
    return float(np.sqrt(risk_aversion * (sigma**2) / eta))


def optimal_trajectory(
    t: float | np.ndarray,
    X: float,
    T: float,
    sigma: float,
    eta: float,
    risk_aversion: float,
) -> np.ndarray:
    """Analytical Almgren-Chriss remaining inventory ``x(t)`` on ``[0, T]``.

    Uses overflow-safe exponential rewriting of ``sinh(kappa*(T-t)) / sinh(kappa*T)``
    and reduces smoothly to TWAP ``X * (1 - t / T)`` as ``kappa * T -> 0``.
    """
    t_arr = np.asarray(t, dtype=np.float64)
    kappa = compute_kappa(risk_aversion, sigma, eta)
    u = kappa * T

    if u < 1e-5:
        # Second-order Taylor expansion around TWAP limit u -> 0
        frac = 1.0 - t_arr / T
        return X * frac * (1.0 - (u**2 / 6.0) * (1.0 - frac**2))

    # Overflow-safe form: (exp(-kappa*t) - exp(-kappa*(2T - t))) / (1 - exp(-2*kappa*T))
    num = np.exp(-kappa * t_arr) - np.exp(-kappa * (2.0 * T - t_arr))
    den = 1.0 - np.exp(-2.0 * u)
    traj = X * (num / den)
    return np.where(t_arr >= T, 0.0, traj)


def optimal_trading_rate(
    t: float | np.ndarray,
    X: float,
    T: float,
    sigma: float,
    eta: float,
    risk_aversion: float,
) -> np.ndarray:
    """Analytical optimal liquidation speed ``v(t) = -dx/dt`` on ``[0, T]``."""
    t_arr = np.asarray(t, dtype=np.float64)
    kappa = compute_kappa(risk_aversion, sigma, eta)
    u = kappa * T

    if u < 1e-5:
        frac = 1.0 - t_arr / T
        return (X / T) * (1.0 + (u**2 / 6.0) * (3.0 * frac**2 - 1.0))

    num = np.exp(-kappa * t_arr) + np.exp(-kappa * (2.0 * T - t_arr))
    den = 1.0 - np.exp(-2.0 * u)
    return X * kappa * (num / den)


def discrete_trade_schedule(
    X: float,
    T: float,
    n_steps: int,
    sigma: float,
    eta: float,
    risk_aversion: float,
) -> dict[str, np.ndarray]:
    """Discretize the analytical trajectory into ``n_steps`` trade slices ``n_k``."""
    t_grid = np.linspace(0.0, T, n_steps + 1)
    inventory = optimal_trajectory(t_grid, X=X, T=T, sigma=sigma, eta=eta, risk_aversion=risk_aversion)
    inventory[0] = X
    inventory[-1] = 0.0
    trades = -np.diff(inventory)
    rates = optimal_trading_rate(t_grid, X=X, T=T, sigma=sigma, eta=eta, risk_aversion=risk_aversion)
    return {
        "t": t_grid,
        "inventory": inventory,
        "trades": trades,
        "trading_rate": rates,
    }


def implementation_shortfall_moments(
    X: float,
    T: float,
    sigma: float,
    eta: float,
    gamma: float,
    risk_aversion: float,
) -> dict[str, float]:
    """Compute exact analytical ``E[IS]``, ``Var[IS]``, and ``Std[IS]``."""
    kappa = compute_kappa(risk_aversion, sigma, eta)
    u = kappa * T
    perm_cost = 0.5 * gamma * (X**2)

    if u < 1e-5:
        temp_cost = eta * (X**2) / T * (1.0 + (u**4) / 45.0)
        var_is = (sigma**2) * (X**2) * (T / 3.0) * (1.0 - (2.0 * u**2) / 15.0)
    else:
        exp_m2u = np.exp(-2.0 * u)
        exp_m4u = np.exp(-4.0 * u)
        denom = (1.0 - exp_m2u) ** 2
        temp_factor = (0.5 * (1.0 - exp_m4u) + 2.0 * u * exp_m2u) / denom
        var_factor = (0.5 * (1.0 - exp_m4u) - 2.0 * u * exp_m2u) / denom

        temp_cost = eta * (X**2) * kappa * temp_factor
        var_is = (sigma**2) * (X**2) * var_factor / kappa

    expected_is = float(perm_cost + temp_cost)
    var_is = float(max(var_is, 0.0))
    std_is = float(np.sqrt(var_is))
    utility = float(expected_is + risk_aversion * var_is)

    return {
        "kappa": kappa,
        "permanent_cost": float(perm_cost),
        "temporary_cost": float(temp_cost),
        "expected_is": expected_is,
        "var_is": var_is,
        "std_is": std_is,
        "utility": utility,
    }


def efficient_execution_frontier(
    X: float,
    T: float,
    sigma: float,
    eta: float,
    gamma: float,
    lambdas: np.ndarray | list[float] | None = None,
) -> pd.DataFrame:
    """Trace the Almgren-Chriss efficient frontier ``E[IS]`` vs ``Std[IS]``."""
    if lambdas is None:
        lam_arr = np.concatenate([[0.0], np.geomspace(1e-8, 1e-3, 12)])
    else:
        lam_arr = np.asarray(lambdas, dtype=np.float64)

    rows = []
    for lam in lam_arr:
        m = implementation_shortfall_moments(X=X, T=T, sigma=sigma, eta=eta, gamma=gamma, risk_aversion=float(lam))
        rows.append(
            {
                "risk_aversion": float(lam),
                "kappa": m["kappa"],
                "expected_is": m["expected_is"],
                "std_is": m["std_is"],
                "var_is": m["var_is"],
                "permanent_cost": m["permanent_cost"],
                "temporary_cost": m["temporary_cost"],
            }
        )
    return pd.DataFrame(rows)


def simulate_execution_is(
    X: float,
    T: float,
    n_steps: int,
    sigma: float,
    eta: float,
    gamma: float,
    risk_aversion: float,
    s0: float = 100.0,
    n_paths: int = 2000,
    seed: int = 42,
) -> dict[str, object]:
    """Monte Carlo verification of Implementation Shortfall for the discrete AC schedule."""
    rng = np.random.default_rng(seed)
    dt = T / n_steps
    sched = discrete_trade_schedule(X=X, T=T, n_steps=n_steps, sigma=sigma, eta=eta, risk_aversion=risk_aversion)
    trades = sched["trades"]  # shape (n_steps,)

    # Arithmetic Brownian motion with permanent + temporary linear price impact
    z = rng.standard_normal((n_paths, n_steps))
    price = np.full(n_paths, s0, dtype=np.float64)
    proceeds = np.zeros(n_paths, dtype=np.float64)

    for k in range(n_steps):
        n_k = trades[k]
        v_k = n_k / dt
        # Execution price suffers permanent impact from prior trades plus temporary impact
        exec_price = price - eta * v_k - 0.5 * gamma * n_k
        proceeds += n_k * exec_price
        # Permanent impact + Brownian price diffusion over the slice
        price = price - gamma * n_k + sigma * np.sqrt(dt) * z[:, k]

    shortfall = X * s0 - proceeds
    return {
        "shortfall": shortfall,
        "mc_expected_is": float(np.mean(shortfall)),
        "mc_std_is": float(np.std(shortfall, ddof=1)),
        "schedule": sched,
    }
