"""Black-Scholes PDE pricing, Heston stochastic volatility, and discrete delta-hedging.

Physics-to-quant bridge
-----------------------
- Black-Scholes PDE maps directly onto the 1D Heat / Diffusion Equation under
  a log-price transformation, with time-to-maturity playing the role of
  diffusive time and variance sigma^2 as diffusivity.
- Heston's model promotes the constant diffusivity to a fluctuating CIR
  stochastic field, generating the implied-volatility smile/skew observed in
  real option markets (solved via Fourier inversion of the characteristic function).
- Discrete-time delta hedging introduces finite-step discretization error whose
  variance scales as O(dt), while proportional transaction costs introduce a
  dissipative friction term scaling as O(1/sqrt(dt)) that diverges as dt -> 0
  unless absorbed into Leland's (1985) modified volatility.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.optimize import brentq
from scipy.stats import norm

from quantlab.data.synthetic_market import simulate_gbm, simulate_heston


def _as_float_or_array(val: np.ndarray, scalar_input: bool) -> float | np.ndarray:
    return float(val) if scalar_input else val


def bs_price(
    S: float | np.ndarray,
    K: float | np.ndarray,
    T: float | np.ndarray,
    r: float,
    sigma: float | np.ndarray,
    option_type: str = "call",
    q: float = 0.0,
) -> float | np.ndarray:
    """Analytical Black-Scholes-Merton price for European call or put options."""
    opt = option_type.lower()
    if opt not in ("call", "put"):
        raise ValueError(f"option_type must be 'call' or 'put', got {option_type!r}.")

    scalar_input = all(np.ndim(x) == 0 for x in (S, K, T, sigma))
    S_arr = np.asarray(S, dtype=np.float64)
    K_arr = np.asarray(K, dtype=np.float64)
    T_arr = np.asarray(T, dtype=np.float64)
    sig_arr = np.asarray(sigma, dtype=np.float64)

    S_b, K_b, T_b, sig_b = np.broadcast_arrays(S_arr, K_arr, T_arr, sig_arr)
    tau_pos = np.maximum(T_b, 0.0)
    disc_s_0 = S_b * np.exp(-q * tau_pos)
    disc_k_0 = K_b * np.exp(-r * tau_pos)
    intrinsic = (
        np.maximum(disc_s_0 - disc_k_0, 0.0)
        if opt == "call"
        else np.maximum(disc_k_0 - disc_s_0, 0.0)
    )

    positive = (T_b > 0.0) & (sig_b > 0.0)
    out = np.array(intrinsic, dtype=np.float64, copy=True)

    if np.any(positive):
        s_p = S_b[positive]
        k_p = K_b[positive]
        t_p = T_b[positive]
        v_p = sig_b[positive]

        sqrt_t = np.sqrt(t_p)
        vol_sqrt_t = v_p * sqrt_t
        d1 = (np.log(s_p / k_p) + (r - q + 0.5 * v_p**2) * t_p) / vol_sqrt_t
        d2 = d1 - vol_sqrt_t

        disc_q = np.exp(-q * t_p)
        disc_r = np.exp(-r * t_p)
        if opt == "call":
            out[positive] = s_p * disc_q * norm.cdf(d1) - k_p * disc_r * norm.cdf(d2)
        else:
            out[positive] = k_p * disc_r * norm.cdf(-d2) - s_p * disc_q * norm.cdf(-d1)

    return _as_float_or_array(out, scalar_input)


def bs_greeks(
    S: float | np.ndarray,
    K: float | np.ndarray,
    T: float | np.ndarray,
    r: float,
    sigma: float | np.ndarray,
    option_type: str = "call",
    q: float = 0.0,
) -> dict[str, float | np.ndarray]:
    """Analytical Black-Scholes price and Greeks (Delta, Gamma, Theta, Vega, Rho).

    Conventions:
    - ``theta`` is per year (``dV/dt = -dV/dT``).
    - ``vega`` is per unit volatility (``dV/dsigma``).
    """
    opt = option_type.lower()
    if opt not in ("call", "put"):
        raise ValueError(f"option_type must be 'call' or 'put', got {option_type!r}.")

    scalar_input = all(np.ndim(x) == 0 for x in (S, K, T, sigma))
    S_b, K_b, T_b, sig_b = np.broadcast_arrays(
        np.asarray(S, dtype=np.float64),
        np.asarray(K, dtype=np.float64),
        np.asarray(T, dtype=np.float64),
        np.asarray(sigma, dtype=np.float64),
    )

    price = np.asarray(bs_price(S_b, K_b, T_b, r, sig_b, option_type=opt, q=q), dtype=np.float64)
    delta = np.where(S_b > K_b, 1.0, 0.0) if opt == "call" else np.where(S_b < K_b, -1.0, 0.0)
    gamma = np.zeros_like(S_b, dtype=np.float64)
    theta = np.zeros_like(S_b, dtype=np.float64)
    vega = np.zeros_like(S_b, dtype=np.float64)
    rho = np.zeros_like(S_b, dtype=np.float64)

    positive = (T_b > 0.0) & (sig_b > 0.0)
    deterministic = (T_b > 0.0) & (sig_b <= 0.0)
    if np.any(deterministic):
        s_d = S_b[deterministic]
        k_d = K_b[deterministic]
        t_d = T_b[deterministic]
        dq_d = np.exp(-q * t_d)
        dr_d = np.exp(-r * t_d)
        pv_s = s_d * dq_d
        pv_k = k_d * dr_d
        if opt == "call":
            itm = pv_s > pv_k
            delta[deterministic] = np.where(itm, dq_d, 0.0)
            theta[deterministic] = np.where(itm, q * pv_s - r * pv_k, 0.0)
            rho[deterministic] = np.where(itm, k_d * t_d * dr_d, 0.0)
        else:
            itm = pv_s < pv_k
            delta[deterministic] = np.where(itm, -dq_d, 0.0)
            theta[deterministic] = np.where(itm, r * pv_k - q * pv_s, 0.0)
            rho[deterministic] = np.where(itm, -k_d * t_d * dr_d, 0.0)

    if np.any(positive):
        s_p = S_b[positive]
        k_p = K_b[positive]
        t_p = T_b[positive]
        v_p = sig_b[positive]

        sqrt_t = np.sqrt(t_p)
        vol_sqrt_t = v_p * sqrt_t
        d1 = (np.log(s_p / k_p) + (r - q + 0.5 * v_p**2) * t_p) / vol_sqrt_t
        d2 = d1 - vol_sqrt_t

        pdf_d1 = norm.pdf(d1)
        disc_q = np.exp(-q * t_p)
        disc_r = np.exp(-r * t_p)

        gamma[positive] = disc_q * pdf_d1 / (s_p * vol_sqrt_t)
        vega[positive] = s_p * disc_q * pdf_d1 * sqrt_t

        if opt == "call":
            delta[positive] = disc_q * norm.cdf(d1)
            theta[positive] = (
                -(s_p * disc_q * pdf_d1 * v_p) / (2.0 * sqrt_t)
                - r * k_p * disc_r * norm.cdf(d2)
                + q * s_p * disc_q * norm.cdf(d1)
            )
            rho[positive] = k_p * t_p * disc_r * norm.cdf(d2)
        else:
            delta[positive] = disc_q * (norm.cdf(d1) - 1.0)
            theta[positive] = (
                -(s_p * disc_q * pdf_d1 * v_p) / (2.0 * sqrt_t)
                + r * k_p * disc_r * norm.cdf(-d2)
                - q * s_p * disc_q * norm.cdf(-d1)
            )
            rho[positive] = -k_p * t_p * disc_r * norm.cdf(-d2)

    return {
        "price": _as_float_or_array(price, scalar_input),
        "delta": _as_float_or_array(delta, scalar_input),
        "gamma": _as_float_or_array(gamma, scalar_input),
        "theta": _as_float_or_array(theta, scalar_input),
        "vega": _as_float_or_array(vega, scalar_input),
        "rho": _as_float_or_array(rho, scalar_input),
    }


def implied_volatility(
    market_price: float,
    S: float,
    K: float,
    T: float,
    r: float,
    option_type: str = "call",
    q: float = 0.0,
    vol_bounds: tuple[float, float] = (1e-6, 5.0),
    tol: float = 1e-8,
) -> float:
    """Invert Black-Scholes price for implied volatility using Brent's method."""
    if T <= 0.0:
        raise ValueError("Time to maturity T must be strictly positive.")

    opt = option_type.lower()
    disc_s = S * np.exp(-q * T)
    disc_k = K * np.exp(-r * T)
    lower_bound = max(disc_s - disc_k, 0.0) if opt == "call" else max(disc_k - disc_s, 0.0)
    upper_bound = disc_s if opt == "call" else disc_k

    if market_price <= lower_bound + 1e-12 or market_price >= upper_bound - 1e-12:
        raise ValueError(
            f"market_price={market_price:.6f} violates no-arbitrage bounds "
            f"({lower_bound:.6f}, {upper_bound:.6f})."
        )

    def objective(vol: float) -> float:
        return float(bs_price(S, K, T, r, vol, option_type=opt, q=q)) - market_price

    return float(brentq(objective, vol_bounds[0], vol_bounds[1], xtol=tol, rtol=tol))


def heston_cf(
    u: np.ndarray | complex,
    T: float,
    r: float,
    v0: float,
    kappa: float,
    theta: float,
    xi: float,
    rho: float,
    q: float = 0.0,
) -> np.ndarray:
    """Characteristic function of ``ln(S_T / S_0)`` under Heston dynamics.

    Uses the Albrecher et al. (2007) formulation free from the "Little Heston
    Trap" branch-cut discontinuity.
    """
    u_arr = np.asarray(u, dtype=np.complex128)
    i = 1j
    a = kappa - rho * xi * i * u_arr
    d = np.sqrt(a**2 + (xi**2) * (i * u_arr + u_arr**2))
    g = (a - d) / (a + d)

    exp_dt = np.exp(-d * T)
    one_minus_g_exp = 1.0 - g * exp_dt
    one_minus_g = 1.0 - g

    C = (
        i * u_arr * (r - q) * T
        + (kappa * theta / (xi**2))
        * ((a - d) * T - 2.0 * np.log(one_minus_g_exp / one_minus_g))
    )
    D = ((a - d) / (xi**2)) * ((1.0 - exp_dt) / one_minus_g_exp)
    return np.exp(C + D * v0)


def heston_call_price_fourier(
    S: float,
    K: float | np.ndarray,
    T: float,
    r: float,
    v0: float,
    kappa: float,
    theta: float,
    xi: float,
    rho: float,
    q: float = 0.0,
    u_max: float = 160.0,
    n_quad: int = 2048,
) -> float | np.ndarray:
    """Price European call option(s) under Heston via Lewis (2001) Fourier inversion.

    Integrates the singularity-free damped Fourier integral using ``np.trapezoid``
    (NumPy 2.5 compatible).
    """
    scalar_input = np.ndim(K) == 0
    K_arr = np.atleast_1d(np.asarray(K, dtype=np.float64))

    u = np.linspace(0.0, u_max, n_quad)
    phi_vals = heston_cf(u - 0.5j, T=T, r=r, v0=v0, kappa=kappa, theta=theta, xi=xi, rho=rho, q=q)
    weight = 1.0 / (u**2 + 0.25)

    # Broadcast across strikes (n_strikes, n_quad)
    log_moneyness = np.log(S / K_arr)[:, None]
    integrand = np.real(np.exp(1j * log_moneyness * u[None, :]) * phi_vals[None, :]) * weight[None, :]
    integral = np.trapezoid(integrand, u, axis=1)

    prices = S * np.exp(-q * T) - (np.sqrt(S * K_arr) * np.exp(-r * T) / np.pi) * integral
    prices = np.maximum(prices, 0.0)
    return float(prices[0]) if scalar_input else prices


def heston_option_price_mc(
    S: float,
    K: float,
    T: float,
    r: float,
    v0: float,
    kappa: float,
    theta: float,
    xi: float,
    rho: float,
    option_type: str = "call",
    n_steps: int = 252,
    n_paths: int = 20000,
    seed: int = 42,
) -> tuple[float, float]:
    """Price a European option under Heston via full-truncation Euler Monte Carlo.

    Returns ``(price, standard_error)``.
    """
    opt = option_type.lower()
    if opt not in ("call", "put"):
        raise ValueError(f"option_type must be 'call' or 'put', got {option_type!r}.")

    _, paths, _ = simulate_heston(
        s0=S,
        v0=v0,
        mu=r,
        kappa=kappa,
        theta=theta,
        xi=xi,
        rho=rho,
        T=T,
        n_steps=n_steps,
        n_paths=n_paths,
        seed=seed,
    )
    s_T = paths[:, -1]
    payoff = np.maximum(s_T - K, 0.0) if opt == "call" else np.maximum(K - s_T, 0.0)
    disc_payoff = np.exp(-r * T) * payoff
    price = float(np.mean(disc_payoff))
    se = float(np.std(disc_payoff, ddof=1) / np.sqrt(n_paths))
    return price, se


def heston_implied_vol_smile(
    S: float,
    strikes: np.ndarray,
    T: float,
    r: float,
    v0: float,
    kappa: float,
    theta: float,
    xi: float,
    rho: float,
    method: str = "fourier",
    n_steps: int = 252,
    n_paths: int = 20000,
    seed: int = 42,
) -> pd.DataFrame:
    """Compute Heston European call prices and Black-Scholes implied volatility smile."""
    k_arr = np.asarray(strikes, dtype=np.float64)
    if method == "fourier":
        call_prices = np.asarray(
            heston_call_price_fourier(S, k_arr, T, r, v0, kappa, theta, xi, rho),
            dtype=np.float64,
        )
    elif method == "mc":
        _, paths, _ = simulate_heston(
            s0=S, v0=v0, mu=r, kappa=kappa, theta=theta, xi=xi, rho=rho,
            T=T, n_steps=n_steps, n_paths=n_paths, seed=seed,
        )
        s_T = paths[:, -1]
        call_prices = np.exp(-r * T) * np.mean(np.maximum(s_T[:, None] - k_arr[None, :], 0.0), axis=0)
    else:
        raise ValueError(f"Unknown method {method!r}; expected 'fourier' or 'mc'.")

    ivs = np.empty_like(k_arr)
    for idx, (k_val, px) in enumerate(zip(k_arr, call_prices)):
        ivs[idx] = implied_volatility(float(px), S, float(k_val), T, r, option_type="call")

    return pd.DataFrame(
        {
            "strike": k_arr,
            "moneyness": k_arr / S,
            "call_price": call_prices,
            "implied_vol": ivs,
        }
    )


def leland_adjusted_volatility(
    sigma: float,
    dt: float,
    cost_rate: float,
    position: str = "short",
) -> float:
    """Leland (1985) modified volatility accounting for proportional transaction costs.

    Parameters
    ----------
    sigma : float
        True underlying annualized volatility.
    dt : float
        Rebalancing interval in years.
    cost_rate : float
        One-way proportional transaction cost rate (e.g., ``0.002`` = 20 bps per
        dollar traded, corresponding to a round-trip spread ``k = 2 * cost_rate``).
    position : str
        ``"short"`` (dealer replicating a long call to hedge a short call, convex
        payoff -> ``sigma * sqrt(1 + Le)``) or ``"long"`` (``sigma * sqrt(max(1 - Le, eps))``).
    """
    if cost_rate <= 0.0:
        return float(sigma)
    leland_num = np.sqrt(8.0 / np.pi) * cost_rate / (sigma * np.sqrt(dt))
    if position == "short":
        return float(sigma * np.sqrt(1.0 + leland_num))
    if position == "long":
        return float(sigma * np.sqrt(max(1.0 - leland_num, 1e-6)))
    raise ValueError(f"position must be 'short' or 'long', got {position!r}.")


def simulate_delta_hedging(
    S0: float = 100.0,
    K: float = 100.0,
    T: float = 0.5,
    r: float = 0.03,
    sigma: float = 0.20,
    n_steps: int = 50,
    n_paths: int = 2000,
    cost_rate: float = 0.0,
    use_leland: bool = False,
    option_type: str = "call",
    seed: int = 42,
) -> dict[str, object]:
    """Simulate self-financing discrete delta-hedging of a short European option.

    At ``t = 0``, the dealer sells one option for ``V_0(S_0, sigma_hedge)``,
    establishes a delta-neutral stock position ``Delta_0``, invests the cash
    residual at risk-free rate ``r``, and rebalances every ``dt = T / n_steps``.
    Proportional transaction costs ``cost_rate * |dDelta| * S_t`` are debited
    from the cash account at each trade.

    Returns
    -------
    dict with hedging P&L distribution and summary diagnostics:
    ``pnl``, ``mean_pnl``, ``std_pnl``, ``var_pnl``, ``rmse_pnl``,
    ``mean_tx_cost``, ``initial_premium``, ``hedging_vol``, ``dt``, ``n_steps``.
    """
    opt = option_type.lower()
    dt = T / n_steps
    hedging_vol = (
        leland_adjusted_volatility(sigma, dt, cost_rate, position="short")
        if (use_leland and cost_rate > 0.0)
        else sigma
    )

    _, paths = simulate_gbm(
        s0=S0, mu=r, sigma=sigma, T=T, n_steps=n_steps, n_paths=n_paths, seed=seed
    )

    initial_premium = float(bs_price(S0, K, T, r, hedging_vol, option_type=opt))
    delta = np.full(n_paths, float(bs_greeks(S0, K, T, r, hedging_vol, option_type=opt)["delta"]))

    init_cost = cost_rate * np.abs(delta) * S0
    cash = initial_premium - delta * S0 - init_cost
    total_tx_cost = np.array(init_cost, dtype=np.float64, copy=True)

    growth = np.exp(r * dt)
    for step in range(1, n_steps):
        cash *= growth
        s_t = paths[:, step]
        tau = T - step * dt
        new_delta = np.asarray(
            bs_greeks(s_t, K, tau, r, hedging_vol, option_type=opt)["delta"],
            dtype=np.float64,
        )
        d_delta = new_delta - delta
        tx_cost = cost_rate * np.abs(d_delta) * s_t
        cash -= d_delta * s_t + tx_cost
        total_tx_cost += tx_cost
        delta = new_delta

    # Maturity settlement at t = T
    cash *= growth
    s_T = paths[:, -1]
    payoff = np.maximum(s_T - K, 0.0) if opt == "call" else np.maximum(K - s_T, 0.0)
    # Liquidate stock hedge at maturity (including closing transaction cost if applicable)
    close_cost = cost_rate * np.abs(delta) * s_T
    total_tx_cost += close_cost
    portfolio_T = cash + delta * s_T - close_cost
    pnl = portfolio_T - payoff

    return {
        "pnl": pnl,
        "mean_pnl": float(np.mean(pnl)),
        "std_pnl": float(np.std(pnl, ddof=1)),
        "var_pnl": float(np.var(pnl, ddof=1)),
        "rmse_pnl": float(np.sqrt(np.mean(pnl**2))),
        "mean_tx_cost": float(np.mean(total_tx_cost)),
        "initial_premium": initial_premium,
        "hedging_vol": float(hedging_vol),
        "dt": float(dt),
        "n_steps": int(n_steps),
    }


def hedging_convergence_study(
    steps_list: tuple[int, ...] = (10, 25, 50, 100, 250),
    S0: float = 100.0,
    K: float = 100.0,
    T: float = 0.5,
    r: float = 0.03,
    sigma: float = 0.20,
    n_paths: int = 2000,
    cost_rate: float = 0.0,
    use_leland: bool = False,
    option_type: str = "call",
    seed: int = 42,
) -> pd.DataFrame:
    """Run discrete delta-hedging across rebalancing frequencies and tabulate scaling."""
    rows = []
    for n_steps in steps_list:
        res = simulate_delta_hedging(
            S0=S0,
            K=K,
            T=T,
            r=r,
            sigma=sigma,
            n_steps=n_steps,
            n_paths=n_paths,
            cost_rate=cost_rate,
            use_leland=use_leland,
            option_type=option_type,
            seed=seed,
        )
        rows.append(
            {
                "n_steps": res["n_steps"],
                "dt": res["dt"],
                "hedging_vol": res["hedging_vol"],
                "initial_premium": res["initial_premium"],
                "mean_pnl": res["mean_pnl"],
                "std_pnl": res["std_pnl"],
                "var_pnl": res["var_pnl"],
                "rmse_pnl": res["rmse_pnl"],
                "mean_tx_cost": res["mean_tx_cost"],
            }
        )
    return pd.DataFrame(rows)
