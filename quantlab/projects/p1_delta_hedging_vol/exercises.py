"""Student exercises for Project 1: Delta-Hedging & Stochastic Volatility.

Complete each function below by replacing ``raise NotImplementedError(...)``
with your derivation. Compare your outputs against ``solutions.py`` or run
the unit tests to verify correctness.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def bs_call_put_price(
    S: float | np.ndarray,
    K: float | np.ndarray,
    T: float | np.ndarray,
    r: float,
    sigma: float | np.ndarray,
    option_type: str = "call",
) -> float | np.ndarray:
    """Exercise 1.1: Implement the analytical Black-Scholes European option pricer.

    Physics bridge
    --------------
    Transforming ``x = ln(S / K)`` and reversed time ``tau = T - t`` maps the
    Black-Scholes PDE onto the 1D Heat Equation ``du/dtau = 1/2 sigma^2 d^2u/dx^2``.
    Convolving the terminal payoff with the Gaussian heat kernel gives:
        d1 = [ln(S / K) + (r + 0.5 * sigma^2) * T] / (sigma * sqrt(T))
        d2 = d1 - sigma * sqrt(T)
        C  = S * Phi(d1) - K * exp(-r * T) * Phi(d2)
        P  = K * exp(-r * T) * Phi(-d2) - S * Phi(-d1)

    Hint: Handle ``T <= 0`` by returning the intrinsic payoff ``max(S - K, 0)``
    (or ``max(K - S, 0)`` for puts). Use ``scipy.stats.norm.cdf``.
    """
    raise NotImplementedError("Exercise 1.1: Implement Black-Scholes call/put pricing.")


def bs_delta_gamma(
    S: float | np.ndarray,
    K: float | np.ndarray,
    T: float | np.ndarray,
    r: float,
    sigma: float | np.ndarray,
    option_type: str = "call",
) -> tuple[float | np.ndarray, float | np.ndarray]:
    """Exercise 1.2: Compute analytical Delta (dV/dS) and Gamma (d^2V/dS^2).

    Mathematical formulas
    ---------------------
        Delta_call = Phi(d1),   Delta_put = Phi(d1) - 1
        Gamma      = phi(d1) / (S * sigma * sqrt(T))
    where ``phi`` is the standard normal PDF.
    """
    raise NotImplementedError("Exercise 1.2: Implement analytical Delta and Gamma.")


def solve_implied_vol(
    market_price: float,
    S: float,
    K: float,
    T: float,
    r: float,
    option_type: str = "call",
) -> float:
    """Exercise 1.3: Invert Black-Scholes price for implied volatility via Brent's method.

    Hint: Because Vega = dC/dsigma > 0 strictly, ``bs_price(sigma) - market_price``
    is strictly monotonic in ``sigma``. Use ``scipy.optimize.brentq`` on ``[1e-6, 5.0]``.
    """
    raise NotImplementedError("Exercise 1.3: Implement Brent implied volatility solver.")


def leland_modified_vol(sigma: float, dt: float, cost_rate: float) -> float:
    """Exercise 1.4: Derive Leland's (1985) modified volatility under proportional costs.

    Physics bridge
    --------------
    Rebalancing a delta hedge every ``dt`` under one-way proportional cost ``c``
    introduces an expected friction rate ``c * sigma * S^2 * |Gamma| * sqrt(2 / (pi * dt))``
    which enters the Black-Scholes PDE as an enhanced diffusion coefficient:
        Le = sqrt(8 / pi) * cost_rate / (sigma * sqrt(dt))
        sigma_leland = sigma * sqrt(1 + Le)
    """
    raise NotImplementedError("Exercise 1.4: Implement Leland's modified volatility.")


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
    """Exercise 1.5: Simulate self-financing discrete delta-hedging of a short call.

    Steps
    -----
    1. Choose ``hedging_vol = leland_modified_vol(...)`` if ``use_leland`` else ``sigma``.
    2. Simulate ``n_paths`` GBM paths with ``quantlab.data.synthetic_market.simulate_gbm``.
    3. Sell the option for ``bs_price(..., hedging_vol)``, buy ``Delta_0`` shares,
       place cash residual in the bank account growing at ``exp(r * dt)``.
    4. At each rebalance step, update ``Delta_t``, debit ``dDelta * S_t`` plus
       proportional transaction cost ``cost_rate * |dDelta| * S_t``.
    5. At maturity ``T``, liquidate stock, pay ``max(S_T - K, 0)``, and compute
       ``mean_pnl``, ``std_pnl``, ``var_pnl``, ``rmse_pnl``, ``mean_tx_cost``.
    """
    raise NotImplementedError("Exercise 1.5: Implement discrete delta-hedging simulator.")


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
    """Exercise 1.6: Price Heston European calls via Fourier inversion and extract IV smile.

    Hint: Use ``quantlab.core.hedging.heston_call_price_fourier`` (or implement
    Lewis's damped integral with ``np.trapezoid``) and invert each price via
    ``solve_implied_vol``.
    """
    raise NotImplementedError("Exercise 1.6: Implement Heston implied volatility smile.")
