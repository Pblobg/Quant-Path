"""Empirical stylized facts and statistical-physics diagnostics for return series.

Physics-to-quant bridge
-----------------------
Financial return series violate the simple Gaussian random walk (free Brownian
motion) in four universal ways reminiscent of turbulent fluids and complex
interacting systems:
1. Fat tails (leptokurtosis, power-law / Student-t tail index nu ~ 3-5).
2. Absence of linear return autocorrelation vs slow power-law decay in |r_t|
   autocorrelation (intermittency / volatility clustering).
3. Leverage effect: negative return-to-future-squared-return correlation.
4. Epps effect: cross-asset correlation decays as the sampling horizon shrinks
   toward high-frequency microstructural timescales.
"""

from __future__ import annotations

import numpy as np
from scipy import stats


def log_returns(prices: np.ndarray) -> np.ndarray:
    """Compute discrete log-returns ``r_t = ln(S_t / S_{t-1})``."""
    arr = np.asarray(prices, dtype=np.float64)
    if arr.ndim != 1 or arr.size < 2:
        raise ValueError("`prices` must be a 1D array with at least 2 elements.")
    if np.any(arr <= 0.0):
        raise ValueError("`prices` must be strictly positive.")
    return np.diff(np.log(arr))


def excess_kurtosis(returns: np.ndarray) -> float:
    """Compute sample Fisher excess kurtosis (0 for a Gaussian distribution)."""
    r = np.asarray(returns, dtype=np.float64)
    return float(stats.kurtosis(r, fisher=True, bias=False))


def fit_student_t_tail(
    returns: np.ndarray,
    tail_fraction: float = 0.05,
) -> dict[str, float]:
    """Estimate heavy-tail exponent via Student-t MLE and Hill tail estimator.

    Parameters
    ----------
    returns : np.ndarray
        1D array of asset returns.
    tail_fraction : float
        Upper/lower fraction of order statistics used in the Hill estimator.

    Returns
    -------
    dict with keys ``nu``, ``loc``, ``scale``, ``hill_alpha_upper``,
    ``hill_alpha_lower``, and ``hill_alpha`` (symmetric |r| Hill estimate).
    """
    r = np.asarray(returns, dtype=np.float64)
    r = r[np.isfinite(r)]
    nu, loc, scale = stats.t.fit(r)

    def _hill(pos_vals: np.ndarray) -> float:
        pos_vals = pos_vals[pos_vals > 0.0]
        if pos_vals.size < 10:
            return float("nan")
        k = max(5, int(np.floor(tail_fraction * pos_vals.size)))
        k = min(k, pos_vals.size - 1)
        sorted_desc = np.sort(pos_vals)[::-1]
        threshold = sorted_desc[k]
        if threshold <= 0.0:
            return float("nan")
        logs = np.log(sorted_desc[:k] / threshold)
        mean_log = float(np.mean(logs))
        return float(1.0 / mean_log) if mean_log > 0.0 else float("nan")

    centered = r - np.mean(r)
    hill_upper = _hill(centered[centered > 0.0])
    hill_lower = _hill(-centered[centered < 0.0])
    hill_abs = _hill(np.abs(centered))

    return {
        "nu": float(nu),
        "loc": float(loc),
        "scale": float(scale),
        "hill_alpha_upper": hill_upper,
        "hill_alpha_lower": hill_lower,
        "hill_alpha": hill_abs,
    }


def autocorrelation(
    x: np.ndarray,
    max_lag: int = 20,
    include_zero: bool = False,
) -> np.ndarray:
    """Compute sample autocorrelation function (ACF) up to ``max_lag``.

    Parameters
    ----------
    x : np.ndarray
        1D time series.
    max_lag : int
        Maximum positive lag to compute.
    include_zero : bool
        If True, return lags ``0..max_lag``; otherwise return ``1..max_lag``.
    """
    arr = np.asarray(x, dtype=np.float64)
    n = arr.size
    if max_lag < 1 or max_lag >= n:
        raise ValueError(f"max_lag={max_lag} must satisfy 1 <= max_lag < len(x)={n}.")

    xc = arr - np.mean(arr)
    denom = float(np.dot(xc, xc))
    start_lag = 0 if include_zero else 1
    lags = range(start_lag, max_lag + 1)

    if denom <= 0.0:
        return np.zeros(len(lags), dtype=np.float64)

    out = np.empty(len(lags), dtype=np.float64)
    for idx, lag in enumerate(lags):
        if lag == 0:
            out[idx] = 1.0
        else:
            out[idx] = float(np.dot(xc[:-lag], xc[lag:]) / denom)
    return out


def volatility_clustering_stats(returns: np.ndarray, max_lag: int = 20) -> dict[str, object]:
    """Compare linear return ACF against absolute-return and squared-return ACF."""
    r = np.asarray(returns, dtype=np.float64)
    ret_acf = autocorrelation(r, max_lag=max_lag)
    abs_acf = autocorrelation(np.abs(r), max_lag=max_lag)
    sq_acf = autocorrelation(r**2, max_lag=max_lag)
    lags = np.arange(1, max_lag + 1)

    k = min(10, max_lag)
    return {
        "lags": lags,
        "return_acf": ret_acf,
        "abs_return_acf": abs_acf,
        "sq_return_acf": sq_acf,
        "mean_ret_acf_1_10": float(np.mean(ret_acf[:k])),
        "mean_abs_acf_1_10": float(np.mean(abs_acf[:k])),
        "mean_sq_acf_1_10": float(np.mean(sq_acf[:k])),
    }


def leverage_effect(returns: np.ndarray, max_lag: int = 10) -> dict[str, object]:
    """Compute empirical leverage correlation ``L(tau) = Corr(r_t, r_{t+tau}^2)``.

    In equity markets, negative returns predict elevated future volatility,
    yielding ``L(tau) < 0`` for small positive lags ``tau``.
    """
    r = np.asarray(returns, dtype=np.float64)
    r_c = r - np.mean(r)
    r2 = r_c**2
    n = r.size

    lags = np.arange(1, max_lag + 1)
    corr_vals = np.empty(max_lag, dtype=np.float64)
    bouchaud_vals = np.empty(max_lag, dtype=np.float64)
    var2 = float(np.mean(r2)) ** 2

    for idx, lag in enumerate(lags):
        a = r_c[: n - lag]
        b = r2[lag:]
        sa = np.std(a)
        sb = np.std(b)
        corr_vals[idx] = float(np.mean((a - np.mean(a)) * (b - np.mean(b))) / (sa * sb)) if (sa > 0 and sb > 0) else 0.0
        bouchaud_vals[idx] = float(np.mean(a * b) / var2) if var2 > 0.0 else 0.0

    k = min(5, max_lag)
    return {
        "lags": lags,
        "leverage_corr": corr_vals,
        "bouchaud_leverage": bouchaud_vals,
        "mean_leverage_1_5": float(np.mean(corr_vals[:k])),
    }


def epps_effect(
    returns_a: np.ndarray,
    returns_b: np.ndarray,
    horizons: tuple[int, ...] = (1, 2, 5, 10, 20, 40),
) -> dict[int, float]:
    """Measure cross-asset correlation across aggregation timescales (Epps effect).

    Aggregates additive log-returns over non-overlapping blocks of size ``h``
    and computes the Pearson correlation at each timescale ``h``.
    """
    ra = np.asarray(returns_a, dtype=np.float64)
    rb = np.asarray(returns_b, dtype=np.float64)
    n = min(ra.size, rb.size)
    ra = ra[:n]
    rb = rb[:n]

    result: dict[int, float] = {}
    for h in horizons:
        n_blocks = n // h
        if n_blocks < 5:
            result[int(h)] = float("nan")
            continue
        agg_a = ra[: n_blocks * h].reshape(n_blocks, h).sum(axis=1)
        agg_b = rb[: n_blocks * h].reshape(n_blocks, h).sum(axis=1)
        result[int(h)] = float(np.corrcoef(agg_a, agg_b)[0, 1])
    return result


def stylized_facts_report(returns: np.ndarray, max_lag: int = 20) -> dict[str, object]:
    """Compute a full suite of stylized-facts diagnostics on a 1D return series."""
    r = np.asarray(returns, dtype=np.float64)
    tail = fit_student_t_tail(r)
    vc = volatility_clustering_stats(r, max_lag=max_lag)
    lev = leverage_effect(r, max_lag=min(10, max_lag))

    return {
        "n_obs": int(r.size),
        "mean": float(np.mean(r)),
        "std": float(np.std(r, ddof=1)),
        "skewness": float(stats.skew(r, bias=False)),
        "excess_kurtosis": excess_kurtosis(r),
        "student_t_nu": tail["nu"],
        "hill_alpha": tail["hill_alpha"],
        "mean_ret_acf_1_10": vc["mean_ret_acf_1_10"],
        "mean_abs_acf_1_10": vc["mean_abs_acf_1_10"],
        "mean_leverage_1_5": lev["mean_leverage_1_5"],
        "volatility_clustering": vc,
        "leverage": lev,
    }
