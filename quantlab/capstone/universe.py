"""Calibrated Multi-Factor Equity Universe Generator & Optional Stooq Real-Data Loader.

Generates a realistic institutional equity panel (N=80 stocks, 5 sectors, T=1260
business days = 5 years) with:
- Market + 5 sector factor structure
- GARCH(1,1) volatility clustering across factors and idiosyncratic residuals
- Fat-tailed Student-t innovations (rescaled to unit variance)
- Realistic low-SNR causal predictive structure (single-day R^2 ~ 0.002-0.004)
  driven by:
  1. Volatility-scaled medium-term momentum (skipping short-term reversal window)
  2. 5-day sector-neutral Ornstein-Uhlenbeck mean reversion
  3. Downside-vs-upside volatility asymmetry
  4. Non-linear volume-liquidity shock x reversal regime interaction
     (Campbell-Grossman-Wang 1993 microstructure capitulation effect)
- Optional Stooq CSV loader via stdlib urllib.request with clean offline fallback.
"""

from __future__ import annotations

import io
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from quantlab.data.market_fetcher import (
    MAX_CSV_BYTES,
    build_safe_stooq_opener,
    build_stooq_url,
    read_bounded_response,
    validate_stooq_url,
    validate_ticker,
)


SECTORS: Tuple[str, ...] = (
    "Technology",
    "Financials",
    "Healthcare",
    "Industrials",
    "Consumer",
)

SECTOR_PREFIX: Dict[str, str] = {
    "Technology": "TECH",
    "Financials": "FIN",
    "Healthcare": "HLTH",
    "Industrials": "IND",
    "Consumer": "CONS",
}

# Curated liquid US equities across the 5 sectors for optional --stooq mode
STOOQ_BASKET: Dict[str, List[str]] = {
    "Technology": [
        "aapl", "msft", "nvda", "avgo", "orcl", "adbe", "crm", "amd",
        "intc", "csco", "txn", "qcom", "amat", "mu", "now", "ibm",
    ],
    "Financials": [
        "jpm", "bac", "wfc", "gs", "ms", "c", "blk", "schw",
        "axp", "spgi", "cb", "mmc", "pnc", "usb", "trow", "aig",
    ],
    "Healthcare": [
        "unh", "jnj", "lly", "abbv", "mrk", "pfe", "tmo", "abt",
        "dhr", "bmy", "amgn", "gild", "cvs", "ci", "isrg", "mdt",
    ],
    "Industrials": [
        "cat", "hon", "unp", "ups", "ba", "rtx", "de", "lmt",
        "ge", "mmm", "etn", "itw", "emr", "fdx", "noc", "csx",
    ],
    "Consumer": [
        "amzn", "wmt", "pg", "ko", "pep", "cost", "hd", "mcd",
        "nke", "sbux", "low", "tgt", "cl", "mdlz", "el", "gis",
    ],
}


@dataclass(frozen=True)
class EquityPanel:
    """Container for point-in-time multi-asset OHLCV & metadata arrays."""

    dates: pd.DatetimeIndex
    tickers: List[str]
    sectors: np.ndarray  # int array of shape (N,) in 0..4
    sector_names: Tuple[str, ...]
    close: np.ndarray  # (T, N)
    open_price: np.ndarray  # (T, N)
    high: np.ndarray  # (T, N)
    low: np.ndarray  # (T, N)
    returns: np.ndarray  # (T, N) simple daily returns
    volume: np.ndarray  # (T, N) share volume
    dollar_volume: np.ndarray  # (T, N) dollar volume
    source: str
    true_daily_r2: float


def _std_student_t(rng: np.random.Generator, df: float, size: Tuple[int, ...]) -> np.ndarray:
    """Draw unit-variance Student-t random variates."""
    raw = rng.standard_t(df=df, size=size)
    scale = np.sqrt((df - 2.0) / df)
    return raw * scale


def _simulate_garch_series(
    rng: np.random.Generator,
    n_days: int,
    n_series: int,
    uncond_vol: np.ndarray,
    alpha: float = 0.07,
    beta: float = 0.90,
    df: float = 6.5,
) -> Tuple[np.ndarray, np.ndarray]:
    """Simulate GARCH(1,1) zero-mean return shocks and conditional volatilities."""
    omega = (1.0 - alpha - beta) * (uncond_vol ** 2)
    z = _std_student_t(rng, df=df, size=(n_days, n_series))

    shocks = np.empty((n_days, n_series), dtype=np.float64)
    sigma = np.empty((n_days, n_series), dtype=np.float64)

    var_t = uncond_vol ** 2
    for t in range(n_days):
        sig_t = np.sqrt(np.maximum(var_t, 1e-10))
        eps_t = sig_t * z[t]
        shocks[t] = eps_t
        sigma[t] = sig_t
        var_t = omega + alpha * (eps_t ** 2) + beta * var_t
        # Cap extreme variance excursions to prevent numerical explosion
        var_t = np.minimum(var_t, (6.0 * uncond_vol) ** 2)

    return shocks, sigma


def _cs_zscore(x: np.ndarray) -> np.ndarray:
    """Cross-sectional z-score across axis 0 (1D vector of N assets)."""
    mu = np.mean(x)
    sd = np.std(x)
    if sd < 1e-12:
        return np.zeros_like(x)
    return np.clip((x - mu) / sd, -3.5, 3.5)


def generate_universe(
    n_assets: int = 80,
    n_days: int = 1260,
    seed: int = 42,
    start_date: str = "2020-01-02",
) -> EquityPanel:
    """Generate a calibrated institutional multi-factor equity panel.

    All predictive alpha embedded into day-t returns is strictly causal
    (computed solely from history up to t-1) with realistic low daily SNR
    (cross-sectional R^2 ~ 0.002-0.004).
    """
    rng = np.random.default_rng(seed)
    n_sectors = len(SECTORS)
    dates = pd.bdate_range(start=start_date, periods=n_days, freq="B")

    # Assign stocks evenly across sectors
    sectors = np.array([i % n_sectors for i in range(n_assets)], dtype=np.int64)
    sector_counts = {s: 0 for s in range(n_sectors)}
    tickers: List[str] = []
    for s in sectors:
        sector_counts[int(s)] += 1
        prefix = SECTOR_PREFIX[SECTORS[int(s)]]
        tickers.append(f"{prefix}{sector_counts[int(s)]:02d}")

    # Factor loadings
    beta_mkt = np.clip(rng.normal(1.0, 0.22, size=n_assets), 0.55, 1.55)
    beta_sec = rng.uniform(0.65, 1.15, size=n_assets)

    # Simulate market + sector GARCH(1,1) factors with Student-t innovations
    mkt_uncond = np.array([0.0095])  # ~15% ann vol
    mkt_shocks, _ = _simulate_garch_series(
        rng, n_days, 1, mkt_uncond, alpha=0.08, beta=0.89, df=6.0
    )
    mkt_ret = mkt_shocks[:, 0] + 0.00032  # ~8% annual equity risk premium

    sec_uncond = rng.uniform(0.0055, 0.0080, size=n_sectors)
    sec_shocks, _ = _simulate_garch_series(
        rng, n_days, n_sectors, sec_uncond, alpha=0.06, beta=0.91, df=6.5
    )

    # Idiosyncratic GARCH(1,1) shocks
    idio_uncond = rng.uniform(0.0115, 0.0185, size=n_assets)  # ~18% to 29% ann idio vol
    idio_shocks, idio_sigma = _simulate_garch_series(
        rng, n_days, n_assets, idio_uncond, alpha=0.06, beta=0.91, df=7.0
    )

    # Baseline log dollar volume & liquidity shocks (AR(1) + idiosyncratic spike)
    base_log_dv = rng.uniform(np.log(2.5e7), np.log(4.5e8), size=n_assets)
    vol_shock_innov = _std_student_t(rng, df=6.0, size=(n_days, n_assets))

    # Allocate arrays and simulate day-by-day so causal alpha feedback is exact
    returns = np.zeros((n_days, n_assets), dtype=np.float64)
    log_dv = np.zeros((n_days, n_assets), dtype=np.float64)
    alpha_true = np.zeros((n_days, n_assets), dtype=np.float64)

    # Precompute sector membership masks for fast demeaning
    sector_masks = [sectors == s for s in range(n_sectors)]

    # Warmup initial state for log dollar volume
    log_dv[0] = base_log_dv + 0.25 * vol_shock_innov[0]
    returns[0] = (
        beta_mkt * mkt_ret[0]
        + beta_sec * sec_shocks[0, sectors]
        + idio_shocks[0]
    )

    # Calibrated daily alpha amplitudes (in daily return units) targeting
    # realistic institutional single-day cross-sectional R^2 ~ 0.0024 - 0.0030
    c_mom = 0.00024         # vol-scaled 63d-skip-5d momentum
    c_rev = -0.00027        # 5d sector-neutral OU reversal
    c_vasym = -0.00018      # downside-upside vol asymmetry penalty
    c_inter_liq = -0.00052  # CGW (1993): reversal x volume-liquidity regime (non-linear interaction)
    c_inter_mom = 0.00040   # Daniel-Moskowitz (2016): momentum persistence in calm vs crash vol regimes

    for t in range(1, n_days):
        # Strictly causal predictive alpha using ONLY history up to t-1
        mu_t = np.zeros(n_assets, dtype=np.float64)

        if t >= 65:
            # 1. Vol-scaled medium-term momentum: r[t-63 : t-5] / vol_63
            r_mom = np.sum(returns[t - 63 : t - 5], axis=0)
            vol_63 = np.std(returns[t - 63 : t], axis=0) + 1e-6
            z_mom = _cs_zscore(r_mom / vol_63)

            # 2. 5-day sector-neutral OU reversal: r[t-5 : t] demeaned by sector
            r_5 = np.sum(returns[t - 5 : t], axis=0)
            r_5_sec = r_5.copy()
            for mask in sector_masks:
                r_5_sec[mask] -= np.mean(r_5[mask])
            z_rev5 = _cs_zscore(r_5_sec)

            # 3. 21-day downside vs upside vol asymmetry
            win_21 = returns[t - 21 : t]
            down_vol = np.sqrt(np.mean(np.minimum(win_21, 0.0) ** 2, axis=0))
            up_vol = np.sqrt(np.mean(np.maximum(win_21, 0.0) ** 2, axis=0))
            tot_vol = np.std(win_21, axis=0) + 1e-6
            z_vasym = _cs_zscore((down_vol - up_vol) / tot_vol)

            # 4. Abnormal volume-liquidity shock (5d vs 63d mean log dollar volume)
            dv_5 = np.mean(log_dv[t - 5 : t], axis=0)
            dv_63 = np.mean(log_dv[t - 63 : t], axis=0)
            z_liq = _cs_zscore(dv_5 - dv_63)

            # 5. Realized 21d volatility regime
            z_vol = _cs_zscore(tot_vol)

            # Non-linear regime interactions discoverable by depth-2 GBDT
            # (note: right-skewed vol/liquidity shocks induce mild positive linear
            # correlation with the base signals rather than exact orthogonality)
            # (a) Campbell-Grossman-Wang (1993): high-volume moves revert, low-volume moves persist
            inter_liq = z_rev5 * np.tanh(1.5 * z_liq)
            # (b) Daniel-Moskowitz (2016): momentum works in low-vol regimes, crashes in high-vol
            inter_mom = z_mom * (-np.tanh(1.5 * z_vol))

            mu_raw = (
                c_mom * z_mom
                + c_rev * z_rev5
                + c_vasym * z_vasym
                + c_inter_liq * _cs_zscore(inter_liq)
                + c_inter_mom * _cs_zscore(inter_mom)
            )
            # Cross-sectionally demean alpha so it doesn't distort market drift
            mu_t = mu_raw - np.mean(mu_raw)

        alpha_true[t] = mu_t
        raw_ret = (
            mu_t
            + beta_mkt * mkt_ret[t]
            + beta_sec * sec_shocks[t, sectors]
            + idio_shocks[t]
        )
        returns[t] = np.clip(raw_ret, -0.35, 0.45)

        # Dollar volume reacts contemporaneously to |return| and reverts toward baseline
        abs_ret_z = np.clip(np.abs(returns[t]) / (idio_sigma[t] + 1e-6) - 0.8, -1.0, 4.0)
        log_dv[t] = (
            0.55 * log_dv[t - 1]
            + 0.45 * base_log_dv
            + 0.22 * abs_ret_z
            + 0.30 * vol_shock_innov[t]
        )

    # Compute realized single-day predictive R^2 on post-warmup period
    ret_cs = returns[65:] - np.mean(returns[65:], axis=1, keepdims=True)
    alpha_cs = alpha_true[65:]
    true_daily_r2 = float(np.var(alpha_cs) / (np.var(ret_cs) + 1e-12))

    # Synthesize consistent OHLCV prices
    p0 = rng.uniform(25.0, 280.0, size=n_assets)
    close = np.empty((n_days, n_assets), dtype=np.float64)
    close[0] = p0
    for t in range(1, n_days):
        close[t] = close[t - 1] * (1.0 + returns[t])

    # Open has modest overnight gap; High/Low consistent with Close, Open, and daily vol
    gap = rng.normal(0.0, 0.35, size=(n_days, n_assets)) * idio_sigma
    open_price = np.empty_like(close)
    open_price[0] = close[0] * (1.0 - 0.5 * returns[0])
    open_price[1:] = close[:-1] * np.clip(1.0 + gap[1:], 0.85, 1.15)

    intraday_span = np.abs(rng.normal(0.75, 0.25, size=(n_days, n_assets))) * idio_sigma
    high = np.maximum(open_price, close) * (1.0 + intraday_span)
    low = np.minimum(open_price, close) * np.maximum(1.0 - intraday_span, 0.5)

    dollar_volume = np.exp(np.clip(log_dv, 12.0, 24.0))
    volume = dollar_volume / np.maximum(close, 1e-4)

    return EquityPanel(
        dates=dates,
        tickers=tickers,
        sectors=sectors,
        sector_names=SECTORS,
        close=close,
        open_price=open_price,
        high=high,
        low=low,
        returns=returns,
        volume=volume,
        dollar_volume=dollar_volume,
        source="calibrated_synthetic_panel",
        true_daily_r2=true_daily_r2,
    )


def load_stooq_universe(
    n_days: int = 1260,
    min_assets: int = 40,
    timeout: float = 4.0,
    fallback_seed: int = 42,
) -> EquityPanel:
    """Attempt to download daily US equity OHLCV from Stooq via stdlib urllib.

    Automatically falls back to `generate_universe(seed=fallback_seed)` if the
    network is unavailable or insufficient aligned tickers are retrieved.

    Notes
    -----
    - **Survivorship bias caveat:** `STOOQ_BASKET` is a curated basket of
      present-day liquid US large-cap equities and drops tickers with fewer
      than `n_days` rows, so live-data runs are for demonstration only and are
      not survivorship-bias-free (unlike point-in-time CRSP/delisting panels).
    - **Causality / missing data:** Missing intermediate quotes are filled
      strictly forward via `.ffill()` (never `.bfill()`, avoiding leading
      lookahead). Note that `.ffill()` can introduce stale zero-return days.
    """
    frames_close: Dict[str, pd.Series] = {}
    frames_open: Dict[str, pd.Series] = {}
    frames_high: Dict[str, pd.Series] = {}
    frames_low: Dict[str, pd.Series] = {}
    frames_vol: Dict[str, pd.Series] = {}
    ticker_sector: Dict[str, int] = {}

    opener = build_safe_stooq_opener()

    for sec_idx, sec_name in enumerate(SECTORS):
        for sym in STOOQ_BASKET[sec_name]:
            try:
                clean_sym = validate_ticker(sym)
                url = build_stooq_url(f"{clean_sym}.us")
            except ValueError:
                continue
            try:
                req = urllib.request.Request(
                    url, headers={"User-Agent": "QuantPath-Capstone/1.0"}
                )
                with opener.open(req, timeout=timeout) as resp:
                    final_url = getattr(resp, "geturl", lambda: url)()
                    if final_url:
                        validate_stooq_url(final_url, allow_www=True)
                    raw = read_bounded_response(resp, max_bytes=MAX_CSV_BYTES).decode(
                        "utf-8", errors="ignore"
                    )
                if "Date,Open,High,Low,Close" not in raw:
                    continue
                df = pd.read_csv(io.StringIO(raw))
                if len(df) < n_days:
                    continue
                df["Date"] = pd.to_datetime(df["Date"])
                df = df.sort_values("Date").set_index("Date").tail(n_days + 5)
                t_up = clean_sym.upper()
                frames_close[t_up] = df["Close"].astype(float)
                frames_open[t_up] = df["Open"].astype(float)
                frames_high[t_up] = df["High"].astype(float)
                frames_low[t_up] = df["Low"].astype(float)
                frames_vol[t_up] = df["Volume"].astype(float)
                ticker_sector[t_up] = sec_idx
            except (urllib.error.URLError, TimeoutError, ValueError, KeyError, OSError):
                continue

    if len(frames_close) < min_assets:
        return generate_universe(n_assets=80, n_days=n_days, seed=fallback_seed)

    close_full = pd.DataFrame(frames_close).sort_index().ffill().dropna(axis=0, how="any")
    if len(close_full) < n_days:
        return generate_universe(n_assets=80, n_days=n_days, seed=fallback_seed)

    close_df = close_full.tail(n_days)
    full_idx = close_full.index
    idx = close_df.index
    cols = list(close_df.columns)

    # Strictly causal forward-fill only (no .bfill() lookahead). Any remaining
    # leading NaN in O/H/L falls back to contemporaneous same-day Close; Volume
    # falls back to 1.0 share.
    open_df = (
        pd.DataFrame(frames_open)
        .reindex(index=full_idx, columns=cols)
        .ffill()
        .loc[idx]
        .fillna(close_df)
    )
    high_df = (
        pd.DataFrame(frames_high)
        .reindex(index=full_idx, columns=cols)
        .ffill()
        .loc[idx]
        .fillna(close_df)
    )
    low_df = (
        pd.DataFrame(frames_low)
        .reindex(index=full_idx, columns=cols)
        .ffill()
        .loc[idx]
        .fillna(close_df)
    )
    vol_df = (
        pd.DataFrame(frames_vol)
        .reindex(index=full_idx, columns=cols)
        .ffill()
        .loc[idx]
        .fillna(1.0)
    )

    close_arr = close_df.to_numpy(dtype=np.float64)
    ret_arr = np.zeros_like(close_arr)
    ret_arr[1:] = close_arr[1:] / np.maximum(close_arr[:-1], 1e-8) - 1.0
    ret_arr = np.clip(ret_arr, -0.4, 0.5)
    vol_arr = np.maximum(vol_df.to_numpy(dtype=np.float64), 1.0)
    dv_arr = vol_arr * close_arr
    sec_arr = np.array([ticker_sector[c] for c in cols], dtype=np.int64)

    return EquityPanel(
        dates=pd.DatetimeIndex(idx),
        tickers=cols,
        sectors=sec_arr,
        sector_names=SECTORS,
        close=close_arr,
        open_price=open_df.to_numpy(dtype=np.float64),
        high=high_df.to_numpy(dtype=np.float64),
        low=low_df.to_numpy(dtype=np.float64),
        returns=ret_arr,
        volume=vol_arr,
        dollar_volume=dv_arr,
        source=f"stooq_real_equities_{len(cols)}",
        true_daily_r2=0.0,
    )
