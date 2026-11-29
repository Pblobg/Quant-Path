"""Deterministic calibrated synthetic market simulators.

Physics-to-quant bridge
-----------------------
- GBM: Free Brownian particle with drift in log-space.
- GARCH(1,1)-t: Langevin dynamics with persistent volatility memory and
  heavy-tailed (Student-t) noise reproducing empirical stylized facts.
- Merton Jump-Diffusion: Compound Poisson shocks superposed on Brownian diffusion.
- Heston Stochastic Volatility: Coupled two-dimensional SDE with Cox-Ingersoll-Ross
  mean-reverting diffusion coefficient (full-truncation Euler scheme).
- Ornstein-Uhlenbeck / Cointegrated Pair: Overdamped Brownian particle in a
  harmonic restoring potential coupled to a drifting hedge ratio beta_t.
- Multi-Factor Equity Panel: Low-rank collective modes (signal) buried in
  high-dimensional Wishart bulk noise.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def make_business_dates(n_steps: int, start: str = "2020-01-02") -> pd.DatetimeIndex:
    """Create a business-day DatetimeIndex of length ``n_steps`` (Pandas 3.0 safe)."""
    return pd.date_range(start=start, periods=n_steps, freq="B")


def simulate_gbm(
    s0: float = 100.0,
    mu: float = 0.08,
    sigma: float = 0.20,
    T: float = 1.0,
    n_steps: int = 252,
    n_paths: int = 1,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray]:
    """Simulate exact Geometric Brownian Motion paths.

    Parameters
    ----------
    s0 : float
        Initial asset price.
    mu : float
        Annualized drift.
    sigma : float
        Annualized volatility.
    T : float
        Time horizon in years.
    n_steps : int
        Number of discrete time increments.
    n_paths : int
        Number of Monte Carlo sample paths.
    seed : int
        Random seed for deterministic reproducibility.

    Returns
    -------
    t : np.ndarray, shape (n_steps + 1,)
        Time grid from 0 to T.
    paths : np.ndarray, shape (n_paths, n_steps + 1)
        Simulated price paths.
    """
    rng = np.random.default_rng(seed)
    dt = T / n_steps
    t = np.linspace(0.0, T, n_steps + 1)

    z = rng.standard_normal((n_paths, n_steps))
    log_increments = (mu - 0.5 * sigma**2) * dt + sigma * np.sqrt(dt) * z

    log_paths = np.empty((n_paths, n_steps + 1), dtype=np.float64)
    log_paths[:, 0] = np.log(s0)
    log_paths[:, 1:] = np.log(s0) + np.cumsum(log_increments, axis=1)
    return t, np.exp(log_paths)


def simulate_garch_student_t(
    n_steps: int = 2500,
    s0: float = 100.0,
    mu: float = 0.0003,
    omega: float = 2.0e-6,
    alpha: float = 0.05,
    beta: float = 0.88,
    df: float = 5.0,
    gamma: float = 0.06,
    seed: int = 42,
) -> dict[str, np.ndarray | pd.DatetimeIndex]:
    """Simulate GARCH(1,1) / GJR-GARCH with standardized Student-t(df) innovations.

    When ``gamma > 0`` (GJR asymmetric term), negative shocks increase next-step
    conditional variance more strongly than positive shocks, reproducing the
    empirical leverage effect alongside fat tails and volatility clustering.
    Setting ``gamma = 0.0`` recovers standard symmetric GARCH(1,1).

    Returns
    -------
    dict with keys:
        ``prices`` (n_steps + 1,), ``returns`` (n_steps,), ``sigma`` (n_steps,),
        ``variance`` (n_steps,), ``innovations`` (n_steps,), ``dates`` (n_steps,).
    """
    if df <= 2.0:
        raise ValueError("Student-t degrees of freedom `df` must be > 2 for finite variance.")
    persistence = alpha + 0.5 * gamma + beta
    if persistence >= 1.0:
        raise ValueError(
            f"GARCH persistence alpha + 0.5*gamma + beta = {persistence:.4f} must be < 1."
        )

    rng = np.random.default_rng(seed)
    raw_t = rng.standard_t(df, size=n_steps)
    # Unit-variance standardization of Student-t(df)
    innovations = raw_t / np.sqrt(df / (df - 2.0))

    uncond_var = omega / (1.0 - persistence)
    variance = np.empty(n_steps, dtype=np.float64)
    returns = np.empty(n_steps, dtype=np.float64)

    var_t = uncond_var
    for i in range(n_steps):
        variance[i] = var_t
        eps_t = np.sqrt(var_t) * innovations[i]
        returns[i] = mu + eps_t
        indicator_neg = 1.0 if eps_t < 0.0 else 0.0
        var_t = omega + (alpha + gamma * indicator_neg) * (eps_t**2) + beta * var_t

    prices = np.empty(n_steps + 1, dtype=np.float64)
    prices[0] = s0
    prices[1:] = s0 * np.exp(np.cumsum(returns))

    return {
        "prices": prices,
        "returns": returns,
        "sigma": np.sqrt(variance),
        "variance": variance,
        "innovations": innovations,
        "dates": make_business_dates(n_steps),
    }


def simulate_merton_jump_diffusion(
    s0: float = 100.0,
    mu: float = 0.08,
    sigma: float = 0.18,
    lam: float = 2.0,
    mu_j: float = -0.04,
    sigma_j: float = 0.08,
    T: float = 1.0,
    n_steps: int = 252,
    n_paths: int = 1,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray]:
    """Simulate Merton (1976) jump-diffusion paths.

    Log-price increments combine Brownian diffusion with compound Poisson jumps
    whose log jump sizes are Normal(mu_j, sigma_j^2), compensated by
    ``lam * (exp(mu_j + 0.5 * sigma_j^2) - 1)`` so ``E[S_T] = s0 * exp(mu * T)``.
    """
    rng = np.random.default_rng(seed)
    dt = T / n_steps
    t = np.linspace(0.0, T, n_steps + 1)

    jump_comp = np.exp(mu_j + 0.5 * sigma_j**2) - 1.0
    drift = (mu - 0.5 * sigma**2 - lam * jump_comp) * dt

    z_diff = rng.standard_normal((n_paths, n_steps))
    n_jumps = rng.poisson(lam * dt, size=(n_paths, n_steps))
    # Sum of n_jumps i.i.d. N(mu_j, sigma_j^2) is N(n_jumps * mu_j, n_jumps * sigma_j^2)
    z_jump = rng.standard_normal((n_paths, n_steps))
    jump_sum = n_jumps * mu_j + np.sqrt(n_jumps) * sigma_j * z_jump

    log_inc = drift + sigma * np.sqrt(dt) * z_diff + jump_sum
    log_paths = np.empty((n_paths, n_steps + 1), dtype=np.float64)
    log_paths[:, 0] = np.log(s0)
    log_paths[:, 1:] = np.log(s0) + np.cumsum(log_inc, axis=1)
    return t, np.exp(log_paths)


def simulate_heston(
    s0: float = 100.0,
    v0: float = 0.04,
    mu: float = 0.05,
    kappa: float = 2.0,
    theta: float = 0.04,
    xi: float = 0.5,
    rho: float = -0.7,
    T: float = 1.0,
    n_steps: int = 252,
    n_paths: int = 1000,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Simulate Heston stochastic volatility model using full-truncation Euler.

    Full-truncation Euler (Lord, Koekkoek & van Dijk 2010) applies ``v^+ = max(v, 0)``
    in both the drift and diffusion coefficients, preventing negative square roots
    and significantly reducing discretization bias when the Feller condition
    ``2 * kappa * theta > xi^2`` is violated.

    Returns
    -------
    t : np.ndarray, shape (n_steps + 1,)
    prices : np.ndarray, shape (n_paths, n_steps + 1)
    variances : np.ndarray, shape (n_paths, n_steps + 1)
    """
    rng = np.random.default_rng(seed)
    dt = T / n_steps
    sqrt_dt = np.sqrt(dt)
    t = np.linspace(0.0, T, n_steps + 1)

    log_s = np.empty((n_paths, n_steps + 1), dtype=np.float64)
    v_raw = np.empty((n_paths, n_steps + 1), dtype=np.float64)
    log_s[:, 0] = np.log(s0)
    v_raw[:, 0] = v0

    z1 = rng.standard_normal((n_paths, n_steps))
    z2 = rng.standard_normal((n_paths, n_steps))
    dw_s = z1
    dw_v = rho * z1 + np.sqrt(max(1.0 - rho**2, 0.0)) * z2

    for i in range(n_steps):
        v_pos = np.maximum(v_raw[:, i], 0.0)
        sqrt_v = np.sqrt(v_pos)
        log_s[:, i + 1] = log_s[:, i] + (mu - 0.5 * v_pos) * dt + sqrt_v * sqrt_dt * dw_s[:, i]
        v_raw[:, i + 1] = (
            v_raw[:, i] + kappa * (theta - v_pos) * dt + xi * sqrt_v * sqrt_dt * dw_v[:, i]
        )

    return t, np.exp(log_s), np.maximum(v_raw, 0.0)


def simulate_ou_process(
    x0: float = 0.0,
    theta: float = 0.0,
    kappa: float = 10.0,
    sigma: float = 0.5,
    T: float = 2.0,
    n_steps: int = 504,
    n_paths: int = 1,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray]:
    """Simulate exact discrete-time Ornstein-Uhlenbeck paths.

    Uses the exact Gaussian transition density of
    ``dX_t = kappa * (theta - X_t) dt + sigma dW_t``.
    """
    rng = np.random.default_rng(seed)
    dt = T / n_steps
    t = np.linspace(0.0, T, n_steps + 1)

    phi = np.exp(-kappa * dt)
    step_std = sigma * np.sqrt((1.0 - np.exp(-2.0 * kappa * dt)) / (2.0 * kappa))

    z = rng.standard_normal((n_paths, n_steps))
    paths = np.empty((n_paths, n_steps + 1), dtype=np.float64)
    paths[:, 0] = x0

    for i in range(n_steps):
        paths[:, i + 1] = theta + (paths[:, i] - theta) * phi + step_std * z[:, i]

    return t, paths


def simulate_cointegrated_pair(
    n_steps: int = 756,
    dt: float = 1.0 / 252.0,
    x0: float = 100.0,
    alpha_0: float = 5.0,
    beta_0: float = 1.2,
    beta_drift_sigma: float = 0.001,
    beta_trend: float = 0.25,
    kappa: float = 45.0,
    spread_sigma: float = 32.0,
    x_mu: float = 0.06,
    x_sigma: float = 0.20,
    seed: int = 42,
) -> pd.DataFrame:
    """Simulate a cointegrated asset pair ``(x, y)`` with a drifting hedge ratio.

    The data-generating process is:
        X_t      ~ GBM(x0, x_mu, x_sigma)
        beta_t   = beta_0 + beta_trend * sin(2 * pi * t / (1.5 * T)) + random walk
        alpha_t  = alpha_0 + slow random walk
        u_t      ~ Ornstein-Uhlenbeck(mean=0, kappa, spread_sigma)
        Y_t      = alpha_t + beta_t * X_t + u_t

    Returns
    -------
    pd.DataFrame
        Indexed by business dates with columns
        ``["x", "y", "alpha_true", "beta_true", "spread_true"]``.
    """
    rng = np.random.default_rng(seed)
    T = n_steps * dt

    _, x_paths = simulate_gbm(
        s0=x0, mu=x_mu, sigma=x_sigma, T=T, n_steps=n_steps - 1, n_paths=1, seed=seed
    )
    x = x_paths[0]

    _, u_paths = simulate_ou_process(
        x0=0.0,
        theta=0.0,
        kappa=kappa,
        sigma=spread_sigma,
        T=T,
        n_steps=n_steps - 1,
        n_paths=1,
        seed=seed + 1,
    )
    spread = u_paths[0]

    time_grid = np.linspace(0.0, 1.0, n_steps)
    beta_rw = np.cumsum(rng.normal(0.0, beta_drift_sigma, size=n_steps))
    beta_rw -= beta_rw[0]
    beta_true = beta_0 + beta_trend * np.sin(1.5 * np.pi * time_grid) + beta_rw

    alpha_rw = np.cumsum(rng.normal(0.0, 0.02, size=n_steps))
    alpha_rw -= alpha_rw[0]
    alpha_true = alpha_0 + alpha_rw

    y = alpha_true + beta_true * x + spread

    return pd.DataFrame(
        {
            "x": x,
            "y": y,
            "alpha_true": alpha_true,
            "beta_true": beta_true,
            "spread_true": spread,
        },
        index=make_business_dates(n_steps),
    )


def simulate_factor_panel(
    n_assets: int = 50,
    n_obs: int = 200,
    n_factors: int = 4,
    factor_vol: float = 0.18,
    idio_vol: float = 0.25,
    dt: float = 1.0 / 252.0,
    seed: int = 42,
) -> dict[str, object]:
    """Simulate a multi-factor daily equity return panel with known true covariance.

    Returns a dictionary containing the in-sample/full ``returns_df`` (DataFrame),
    ``returns`` (T x N ndarray), ``true_cov`` (daily covariance), ``true_corr``,
    ``true_mu`` (daily expected returns), and factor ``loadings`` (N x K).
    """
    rng = np.random.default_rng(seed)

    # First factor is a broad market mode (positive loadings); remaining are sector modes
    loadings = np.zeros((n_assets, n_factors), dtype=np.float64)
    loadings[:, 0] = rng.uniform(0.6, 1.3, size=n_assets)
    if n_factors > 1:
        sector_ids = np.arange(n_assets) % (n_factors - 1)
        for k in range(1, n_factors):
            mask = sector_ids == (k - 1)
            loadings[mask, k] = rng.uniform(0.5, 1.0, size=int(np.sum(mask)))
            loadings[~mask, k] = rng.normal(0.0, 0.15, size=int(np.sum(~mask)))

    # Factor covariance (daily)
    f_scales = np.linspace(factor_vol, factor_vol * 0.55, n_factors) * np.sqrt(dt)
    factor_cov = np.diag(f_scales**2)

    # Heterogeneous idiosyncratic volatilities (daily)
    idio_stds = rng.uniform(0.7, 1.4, size=n_assets) * idio_vol * np.sqrt(dt)
    idio_cov = np.diag(idio_stds**2)

    true_cov = loadings @ factor_cov @ loadings.T + idio_cov
    true_std = np.sqrt(np.diag(true_cov))
    true_corr = true_cov / np.outer(true_std, true_std)

    # Calibrated daily expected returns (risk premium proportional to market beta + small alpha)
    true_mu = (0.04 + 0.05 * loadings[:, 0] + rng.normal(0.0, 0.015, size=n_assets)) * dt

    # Draw observations
    factors = rng.normal(0.0, 1.0, size=(n_obs, n_factors)) * f_scales
    idio = rng.normal(0.0, 1.0, size=(n_obs, n_assets)) * idio_stds
    returns = true_mu + factors @ loadings.T + idio

    cols = [f"A{i:02d}" for i in range(n_assets)]
    returns_df = pd.DataFrame(returns, index=make_business_dates(n_obs), columns=cols)

    return {
        "returns_df": returns_df,
        "returns": returns,
        "true_cov": true_cov,
        "true_corr": true_corr,
        "true_mu": true_mu,
        "loadings": loadings,
    }


def simulate_ohlcv_series(
    symbol: str = "SYNTH",
    n_steps: int = 504,
    s0: float = 100.0,
    seed: int = 42,
) -> pd.DataFrame:
    """Generate a realistic daily OHLCV DataFrame backed by GARCH(1,1)-t dynamics."""
    # Derive deterministic per-symbol seed while preserving default behavior
    symbol_offset = sum(ord(ch) for ch in symbol.upper()) % 1000
    sim = simulate_garch_student_t(n_steps=n_steps, s0=s0, seed=seed + symbol_offset)
    rng = np.random.default_rng(seed + symbol_offset + 7)

    close = sim["prices"][1:]
    open_px = sim["prices"][:-1] * np.exp(rng.normal(0.0, 0.002, size=n_steps))
    intraday_span = np.abs(rng.normal(0.0, 0.65, size=n_steps)) * sim["sigma"]
    high = np.maximum(open_px, close) * np.exp(intraday_span)
    low = np.minimum(open_px, close) * np.exp(-intraday_span)
    volume = np.round(1e6 * (1.0 + 15.0 * np.abs(sim["returns"])) * rng.uniform(0.8, 1.3, size=n_steps))

    df = pd.DataFrame(
        {
            "Open": open_px,
            "High": high,
            "Low": low,
            "Close": close,
            "Volume": volume.astype(np.int64),
        },
        index=sim["dates"],
    )
    df.index.name = "Date"
    return df
