"""Strictly Causal Point-in-Time Cross-Sectional Feature Engineering.

Every feature at date t is computed strictly from information observed up to
and including close of date t (zero future leakage). Each feature is
cross-sectionally rank-normalized via Gaussian inverse CDF, winsorized at
[-3, 3], and standardized to exact mean=0 and std=1 across assets at date t.
"""

from __future__ import annotations

from typing import List, Tuple

import numpy as np
from scipy.stats import norm, rankdata

from .universe import EquityPanel


FEATURE_NAMES: Tuple[str, ...] = (
    "rev_5d_sec",
    "rev_2d_sec",
    "mom_63_5_vol",
    "mom_21_5_vol",
    "vol_21d",
    "vol_ratio_5_63",
    "vol_asym_21d",
    "vol_shock_5_63",
    "amihud_21d",
    "hl_range_ratio",
)


def cross_sectional_rank_norm(
    raw: np.ndarray,
    clip_z: float = 3.0,
) -> np.ndarray:
    """Rank-normalize, Gaussianize, winsorize, and standardize row-by-row.

    Strictly causal per date t: row t uses ONLY cross-sectional values at date t.
    """
    n_days, n_assets = raw.shape
    out = np.zeros((n_days, n_assets), dtype=np.float64)

    # Fast vectorized path for rows where all entries are finite
    all_finite = np.all(np.isfinite(raw), axis=1)
    if np.any(all_finite):
        sub = raw[all_finite]
        non_const = np.ptp(sub, axis=1) >= 1e-14
        if np.any(non_const):
            idx_rows = np.where(all_finite)[0][non_const]
            vals = sub[non_const]
            ranks = np.argsort(np.argsort(vals, axis=1), axis=1).astype(np.float64) + 1.0
            u = np.clip((ranks - 0.5) / float(n_assets), 1e-4, 1.0 - 1e-4)
            z = np.clip(norm.ppf(u), -clip_z, clip_z)
            mu = np.mean(z, axis=1, keepdims=True)
            sd = np.std(z, axis=1, keepdims=True)
            out[idx_rows] = np.where(sd > 1e-12, (z - mu) / np.maximum(sd, 1e-12), 0.0)

    # Handle any partially-finite rows individually
    partial_rows = np.where(~all_finite)[0]
    for t in partial_rows:
        row = raw[t]
        finite = np.isfinite(row)
        if np.sum(finite) < 3:
            continue
        vals = row.copy()
        vals[~finite] = float(np.median(row[finite]))
        if np.ptp(vals) < 1e-14:
            continue
        ranks = rankdata(vals, method="average")
        u = np.clip((ranks - 0.5) / float(n_assets), 1e-4, 1.0 - 1e-4)
        z = np.clip(norm.ppf(u), -clip_z, clip_z)
        mu = float(np.mean(z))
        sd = float(np.std(z))
        if sd > 1e-12:
            out[t] = (z - mu) / sd

    return out


def _rolling_sum_causal(arr: np.ndarray, window: int) -> np.ndarray:
    """Strictly causal rolling sum along axis 0: sum(arr[t-window+1 : t+1])."""
    n_days, n_assets = arr.shape
    out = np.full((n_days, n_assets), np.nan, dtype=np.float64)
    cs = np.cumsum(arr, axis=0)
    out[window - 1] = cs[window - 1]
    if n_days > window:
        out[window:] = cs[window:] - cs[:-window]
    return out


def _rolling_mean_causal(arr: np.ndarray, window: int) -> np.ndarray:
    """Strictly causal rolling mean along axis 0."""
    return _rolling_sum_causal(arr, window) / float(window)


def _rolling_std_causal(arr: np.ndarray, window: int) -> np.ndarray:
    """Strictly causal rolling population std along axis 0."""
    mean1 = _rolling_mean_causal(arr, window)
    mean2 = _rolling_mean_causal(arr ** 2, window)
    var = np.maximum(mean2 - mean1 ** 2, 0.0)
    return np.sqrt(var)


def _sector_demean(arr: np.ndarray, sectors: np.ndarray) -> np.ndarray:
    """Demean each row cross-sectionally within each sector without empty-slice warnings."""
    out = arr.copy()
    for s in np.unique(sectors):
        mask = sectors == s
        sub = arr[:, mask]
        valid = np.any(np.isfinite(sub), axis=1)
        if np.any(valid):
            sec_mean = np.nanmean(sub[valid], axis=1, keepdims=True)
            out[np.ix_(valid, np.where(mask)[0])] = sub[valid] - sec_mean
    return out


def build_features(
    panel: EquityPanel,
) -> Tuple[np.ndarray, List[str]]:
    """Compute strictly causal, cross-sectionally normalized feature tensor.

    Returns
    -------
    X : np.ndarray, shape (T, N, K)
        Point-in-time feature tensor. Rows before warmup (t < 64) are zero-filled
        where lookbacks are incomplete; valid modeling starts at t >= 65.
    feature_names : List[str]
        Ordered list of K=10 feature names.
    """
    ret = panel.returns
    log_dv = np.log(np.maximum(panel.dollar_volume, 1.0))
    sectors = panel.sectors
    n_days, n_assets = ret.shape

    # 1. 5-day sector-neutral cumulative return (OU reversal signal)
    r5 = _rolling_sum_causal(ret, 5)
    rev_5d_sec = _sector_demean(r5, sectors)

    # 2. 2-day sector-neutral cumulative return (short-term liquidity bounce)
    r2 = _rolling_sum_causal(ret, 2)
    rev_2d_sec = _sector_demean(r2, sectors)

    # 3. 63-day momentum skipping last 5 days, scaled by 63d realized vol
    r63 = _rolling_sum_causal(ret, 63)
    vol63 = _rolling_std_causal(ret, 63) + 1e-6
    mom_63_5_vol = (r63 - r5) / vol63

    # 4. 21-day momentum skipping last 5 days, scaled by 21d realized vol
    r21 = _rolling_sum_causal(ret, 21)
    vol21 = _rolling_std_causal(ret, 21) + 1e-6
    mom_21_5_vol = (r21 - r5) / vol21

    # 5. 21-day realized volatility
    vol_21d = vol21

    # 6. Short/long volatility regime ratio
    vol5 = _rolling_std_causal(ret, 5) + 1e-6
    vol_ratio_5_63 = vol5 / vol63

    # 7. Downside minus upside semivolatility asymmetry (21d)
    neg_sq = np.minimum(ret, 0.0) ** 2
    pos_sq = np.maximum(ret, 0.0) ** 2
    down_vol = np.sqrt(np.maximum(_rolling_mean_causal(neg_sq, 21), 0.0))
    up_vol = np.sqrt(np.maximum(_rolling_mean_causal(pos_sq, 21), 0.0))
    vol_asym_21d = (down_vol - up_vol) / vol21

    # 8. Volume-liquidity shock: 5d vs 63d log dollar volume
    dv5 = _rolling_mean_causal(log_dv, 5)
    dv63 = _rolling_mean_causal(log_dv, 63)
    vol_shock_5_63 = dv5 - dv63

    # 9. Amihud illiquidity (21d mean of |r| / dollar_volume)
    illiq_daily = np.abs(ret) / np.maximum(panel.dollar_volume, 1e3)
    amihud_21d = _rolling_mean_causal(illiq_daily, 21)

    # 10. Intraday High-Low range ratio (5d vs 63d)
    hl_daily = np.log(np.maximum(panel.high, 1e-6) / np.maximum(panel.low, 1e-6))
    hl5 = _rolling_mean_causal(hl_daily, 5)
    hl63 = _rolling_mean_causal(hl_daily, 63) + 1e-6
    hl_range_ratio = hl5 / hl63

    raw_list = [
        rev_5d_sec,
        rev_2d_sec,
        mom_63_5_vol,
        mom_21_5_vol,
        vol_21d,
        vol_ratio_5_63,
        vol_asym_21d,
        vol_shock_5_63,
        amihud_21d,
        hl_range_ratio,
    ]

    n_feat = len(raw_list)
    X = np.zeros((n_days, n_assets, n_feat), dtype=np.float64)
    for k, raw_feat in enumerate(raw_list):
        X[:, :, k] = cross_sectional_rank_norm(raw_feat, clip_z=3.0)

    return X, list(FEATURE_NAMES)


def build_forward_returns(
    returns: np.ndarray,
    horizon: int = 5,
    cross_section_demean: bool = False,
) -> np.ndarray:
    """Compute h-day compounded forward returns aligned at decision date t.

    At date t, the forward return spans trading days [t+1, ..., t+horizon].
    Rows t >= T - horizon are NaN because the full h-day window is unobserved.
    """
    n_days, n_assets = returns.shape
    fwd = np.full((n_days, n_assets), np.nan, dtype=np.float64)

    log_1pr = np.log1p(np.clip(returns, -0.95, 10.0))
    cs = np.cumsum(log_1pr, axis=0)

    # Sum of log(1+r) over [t+1 .. t+horizon] = cs[t+horizon] - cs[t]
    valid_end = n_days - horizon
    if valid_end > 0:
        fwd[:valid_end] = np.expm1(cs[horizon:] - cs[:-horizon])

    if cross_section_demean and valid_end > 0:
        row_mean = np.mean(fwd[:valid_end], axis=1, keepdims=True)
        fwd[:valid_end] = fwd[:valid_end] - row_mean

    return fwd
