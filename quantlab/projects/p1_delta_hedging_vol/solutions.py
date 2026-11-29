"""Reference solutions for Project 1: Delta-Hedging & Stochastic Volatility."""

from __future__ import annotations

import numpy as np
import pandas as pd

from quantlab.core.hedging import (
    bs_greeks,
    bs_price,
    heston_implied_vol_smile,
    implied_volatility,
    leland_adjusted_volatility,
    simulate_delta_hedging,
)


def bs_call_put_price(
    S: float | np.ndarray,
    K: float | np.ndarray,
    T: float | np.ndarray,
    r: float,
    sigma: float | np.ndarray,
    option_type: str = "call",
) -> float | np.ndarray:
    """Reference solution for Exercise 1.1."""
    return bs_price(S=S, K=K, T=T, r=r, sigma=sigma, option_type=option_type)


def bs_delta_gamma(
    S: float | np.ndarray,
    K: float | np.ndarray,
    T: float | np.ndarray,
    r: float,
    sigma: float | np.ndarray,
    option_type: str = "call",
) -> tuple[float | np.ndarray, float | np.ndarray]:
    """Reference solution for Exercise 1.2."""
    greeks = bs_greeks(S=S, K=K, T=T, r=r, sigma=sigma, option_type=option_type)
    return greeks["delta"], greeks["gamma"]


def solve_implied_vol(
    market_price: float,
    S: float,
    K: float,
    T: float,
    r: float,
    option_type: str = "call",
) -> float:
    """Reference solution for Exercise 1.3."""
    return implied_volatility(
        market_price=market_price, S=S, K=K, T=T, r=r, option_type=option_type
    )


def leland_modified_vol(sigma: float, dt: float, cost_rate: float) -> float:
    """Reference solution for Exercise 1.4."""
    return leland_adjusted_volatility(sigma=sigma, dt=dt, cost_rate=cost_rate, position="short")


def run_discrete_delta_hedge(
    S0: float = 100.0,
    K: float = 100.0,
    T: float = 0.5,
    r: float = 0.03,
    sigma: float = 0.20,
    n_steps: int = 50,
    n_paths: int = 2000,
    cost_rate: float = 0.0,
    use_leland: bool = False,
    seed: int = 42,
) -> dict[str, object]:
    """Reference solution for Exercise 1.5."""
    return simulate_delta_hedging(
        S0=S0,
        K=K,
        T=T,
        r=r,
        sigma=sigma,
        n_steps=n_steps,
        n_paths=n_paths,
        cost_rate=cost_rate,
        use_leland=use_leland,
        option_type="call",
        seed=seed,
    )


def compute_heston_smile(
    S: float,
    strikes: np.ndarray,
    T: float,
    r: float,
    v0: float,
    kappa: float,
    theta: float,
    xi: float,
    rho: float,
) -> pd.DataFrame:
    """Reference solution for Exercise 1.6."""
    return heston_implied_vol_smile(
        S=S,
        strikes=strikes,
        T=T,
        r=r,
        v0=v0,
        kappa=kappa,
        theta=theta,
        xi=xi,
        rho=rho,
        method="fourier",
    )
