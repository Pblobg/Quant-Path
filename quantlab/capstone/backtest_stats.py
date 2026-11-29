"""Institutional Backtest Statistics, IC Diagnostics & Deflated Sharpe Ratio.

Implements:
- Daily cross-sectional Spearman Rank IC, ICIR, and Newey-West HAC t-statistic
  (properly accounting for autocorrelation of overlapping h-day labels)
- IC Horizon Decay across h in {1, 2, 5, 10, 20}
- Realistic Transaction Cost Engine: linear spread/commission (8 bps one-way)
  + quadratic market impact, with drift-adjusted pre-rebalance weights
- Gross vs Net Sharpe, Max Drawdown, Daily & Annual One-Way Turnover,
  Breakeven Cost (bps)
- Bailey & Lopez de Prado (2014) Deflated Sharpe Ratio (DSR) correcting for
  non-normal skewness/kurtosis and multiple-testing selection bias.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

import numpy as np
from scipy.stats import kurtosis, norm, skew, spearmanr

from .features import build_forward_returns


EULER_MASCHERONI = 0.5772156649015329


@dataclass(frozen=True)
class PortfolioBacktestResult:
    """Complete daily time series and summary statistics for one strategy."""

    gross_daily_returns: np.ndarray
    net_daily_returns: np.ndarray
    gross_cum_returns: np.ndarray
    net_cum_returns: np.ndarray
    daily_one_way_turnover: np.ndarray
    daily_linear_cost: np.ndarray
    daily_quad_cost: np.ndarray
    gross_sharpe: float
    net_sharpe: float
    max_drawdown: float
    daily_turnover: float
    annual_turnover: float
    breakeven_cost_bps: float
    realized_ann_vol: float


def compute_daily_rank_ic(
    preds: np.ndarray,
    fwd_returns: np.ndarray,
    eval_indices: np.ndarray,
) -> np.ndarray:
    """Compute daily cross-sectional Spearman Rank IC over `eval_indices`."""
    ics = np.full(len(eval_indices), np.nan, dtype=np.float64)
    for idx, t in enumerate(eval_indices):
        p = preds[idx]
        y = fwd_returns[t]
        valid = np.isfinite(p) & np.isfinite(y)
        if np.sum(valid) < 5:
            continue
        pv, yv = p[valid], y[valid]
        if np.std(pv) < 1e-12 or np.std(yv) < 1e-12:
            continue
        r = float(spearmanr(pv, yv).statistic)
        if np.isfinite(r):
            ics[idx] = r
    return ics


def newey_west_tstat(series: np.ndarray, max_lag: int = 4) -> float:
    """Newey-West HAC t-statistic for the mean of an autocorrelated series."""
    x = series[np.isfinite(series)]
    n = len(x)
    if n < 5:
        return 0.0
    mu = float(np.mean(x))
    xc = x - mu
    gamma0 = float(np.dot(xc, xc)) / float(n)
    lrv = gamma0
    lags = min(max_lag, n - 2)
    for lag in range(1, lags + 1):
        w = 1.0 - float(lag) / float(lags + 1)
        cov_l = float(np.dot(xc[lag:], xc[:-lag])) / float(n)
        lrv += 2.0 * w * cov_l
    se = np.sqrt(max(lrv, 1e-16) / float(n))
    return float(mu / se)


def compute_ic_stats(
    daily_ics: np.ndarray,
    horizon: int = 5,
) -> Dict[str, float]:
    """Compute Mean Rank IC, daily ICIR, and Newey-West HAC t-stat."""
    valid = daily_ics[np.isfinite(daily_ics)]
    if len(valid) < 3:
        return {"meanRankIC": 0.0, "icir": 0.0, "icTStat": 0.0}
    mean_ic = float(np.mean(valid))
    std_ic = float(np.std(valid, ddof=1))
    icir = float(mean_ic / std_ic) if std_ic > 1e-12 else 0.0
    tstat = newey_west_tstat(valid, max_lag=max(horizon - 1, 0))
    return {
        "meanRankIC": mean_ic,
        "icir": icir,
        "icTStat": tstat,
    }


def compute_ic_decay(
    preds_ridge: np.ndarray,
    preds_gbdt: np.ndarray,
    preds_ensemble: np.ndarray,
    returns: np.ndarray,
    eval_indices: np.ndarray,
    horizons: Sequence[int] = (1, 2, 5, 10, 20),
) -> List[Dict[str, float]]:
    """Compute Mean Rank IC across forward return horizons h in {1, 2, 5, 10, 20}."""
    decay_rows: List[Dict[str, float]] = []
    for h in horizons:
        fwd_h = build_forward_returns(returns, horizon=int(h), cross_section_demean=False)
        ic_r = compute_daily_rank_ic(preds_ridge, fwd_h, eval_indices)
        ic_g = compute_daily_rank_ic(preds_gbdt, fwd_h, eval_indices)
        ic_e = compute_daily_rank_ic(preds_ensemble, fwd_h, eval_indices)
        decay_rows.append(
            {
                "horizon": int(h),
                "ridgeIC": float(np.nanmean(ic_r)) if np.any(np.isfinite(ic_r)) else 0.0,
                "gbdtIC": float(np.nanmean(ic_g)) if np.any(np.isfinite(ic_g)) else 0.0,
                "ensembleIC": float(np.nanmean(ic_e)) if np.any(np.isfinite(ic_e)) else 0.0,
            }
        )
    return decay_rows


def compute_max_drawdown(daily_returns: np.ndarray) -> float:
    """Compute maximum peak-to-trough drawdown (negative float, e.g. -0.08)."""
    equity = np.cumprod(1.0 + daily_returns)
    peak = np.maximum.accumulate(np.maximum(equity, 1e-12))
    dd = equity / peak - 1.0
    return float(np.min(dd)) if len(dd) > 0 else 0.0


def simulate_portfolio_returns(
    weights: np.ndarray,
    next_day_returns: np.ndarray,
    cost_bps: float = 8.0,
    quad_impact_coeff: float = 0.0020,
) -> PortfolioBacktestResult:
    """Simulate realistic daily gross & net PnL for dollar-neutral weights.

    At the close of day t:
    - Existing weights from day t-1 have drifted with day-t returns to w_drifted.
    - Rebalance trade is dw_t = w_t - w_drifted.
    - Linear cost: (cost_bps * 1e-4) * sum(|dw_t|)  [8 bps per dollar traded one-way].
    - Quadratic market impact: quad_impact_coeff * sum(dw_t^2).
    - One-way turnover: 0.5 * sum(|dw_t|).
    - Next day's gross return: w_t^T r_{t+1}.
    """
    n_days, n_assets = weights.shape
    gross_ret = np.zeros(n_days, dtype=np.float64)
    net_ret = np.zeros(n_days, dtype=np.float64)
    one_way_to = np.zeros(n_days, dtype=np.float64)
    lin_cost = np.zeros(n_days, dtype=np.float64)
    quad_cost = np.zeros(n_days, dtype=np.float64)
    traded_notional = np.zeros(n_days, dtype=np.float64)

    lin_rate = cost_bps * 1e-4
    w_prev_drifted = np.zeros(n_assets, dtype=np.float64)

    for t in range(n_days):
        w_t = weights[t]
        dw = w_t - w_prev_drifted
        notional = float(np.sum(np.abs(dw)))
        traded_notional[t] = notional
        one_way_to[t] = 0.5 * notional

        c_lin = lin_rate * notional
        c_quad = quad_impact_coeff * float(np.dot(dw, dw))
        lin_cost[t] = c_lin
        quad_cost[t] = c_quad

        r_next = next_day_returns[t]
        g_t = float(np.dot(w_t, r_next))
        gross_ret[t] = g_t
        net_ret[t] = g_t - c_lin - c_quad

        # Self-financing drift of weights over next trading day
        w_prev_drifted = w_t * (1.0 + r_next) / max(1.0 + g_t, 0.25)

    gross_cum = np.cumprod(1.0 + gross_ret) - 1.0
    net_cum = np.cumprod(1.0 + net_ret) - 1.0

    g_std = float(np.std(gross_ret, ddof=1))
    n_std = float(np.std(net_ret, ddof=1))
    gross_sharpe = float(np.sqrt(252.0) * np.mean(gross_ret) / g_std) if g_std > 1e-12 else 0.0
    net_sharpe = float(np.sqrt(252.0) * np.mean(net_ret) / n_std) if n_std > 1e-12 else 0.0

    mdd = compute_max_drawdown(net_ret)
    # Exclude day-0 initial portfolio ramp when computing steady-state daily turnover
    steady_to = one_way_to[1:] if n_days > 5 else one_way_to
    daily_to = float(np.mean(steady_to))
    annual_to = daily_to * 252.0

    tot_traded = float(np.sum(traded_notional))
    if tot_traded > 1e-12:
        breakeven_bps = float((np.sum(gross_ret) - np.sum(quad_cost)) / tot_traded * 1e4)
    else:
        breakeven_bps = 0.0

    realized_ann_vol = float(n_std * np.sqrt(252.0))

    return PortfolioBacktestResult(
        gross_daily_returns=gross_ret,
        net_daily_returns=net_ret,
        gross_cum_returns=gross_cum,
        net_cum_returns=net_cum,
        daily_one_way_turnover=one_way_to,
        daily_linear_cost=lin_cost,
        daily_quad_cost=quad_cost,
        gross_sharpe=gross_sharpe,
        net_sharpe=net_sharpe,
        max_drawdown=mdd,
        daily_turnover=daily_to,
        annual_turnover=annual_to,
        breakeven_cost_bps=breakeven_bps,
        realized_ann_vol=realized_ann_vol,
    )


def compute_deflated_sharpe_ratio(
    daily_net_returns: np.ndarray,
    trial_daily_sharpes: Sequence[float],
) -> float:
    """Bailey & Lopez de Prado (2014) Deflated Sharpe Ratio (DSR) probability.

    Computes P(true SR > E[max SR_0]) accounting for:
    1. Sample skewness (gamma_3) and Pearson kurtosis (gamma_4)
    2. Multiple testing across M_trials strategy/model specifications.

    Returns
    -------
    float in [0.0, 1.0]
        Probability that the observed Sharpe ratio exceeds the expected
        maximum false-discovery Sharpe ratio under the null.
    """
    r = daily_net_returns[np.isfinite(daily_net_returns)]
    t_len = len(r)
    if t_len < 10:
        return 0.0

    sd = float(np.std(r, ddof=1))
    if sd < 1e-12:
        return 0.0

    sr_hat = float(np.mean(r) / sd)  # non-annualized daily Sharpe
    g3 = float(skew(r, bias=False))
    # scipy kurtosis(fisher=False) returns Pearson kurtosis (3.0 for Gaussian)
    g4 = float(kurtosis(r, fisher=False, bias=False))

    trials = np.asarray(trial_daily_sharpes, dtype=np.float64)
    trials = trials[np.isfinite(trials)]
    n_trials = max(len(trials), 2)

    # Cross-sectional variance of trial Sharpe ratios (non-annualized daily units)
    var_sr = float(np.var(trials, ddof=1)) if len(trials) >= 2 else (1.0 / float(t_len))
    # Lower-bound variance by standard null sampling variance 1/T so SR0 is never trivial
    var_sr = max(var_sr, 0.25 / float(t_len))
    std_sr = np.sqrt(var_sr)

    # Expected maximum daily Sharpe under H0 (Extreme Value Theory approximation)
    z1 = float(norm.ppf(1.0 - 1.0 / float(n_trials)))
    z2 = float(norm.ppf(1.0 - 1.0 / (float(n_trials) * np.e)))
    sr_0 = std_sr * ((1.0 - EULER_MASCHERONI) * z1 + EULER_MASCHERONI * z2)

    denom_sq = 1.0 - g3 * sr_hat + ((g4 - 1.0) / 4.0) * (sr_hat ** 2)
    denom = np.sqrt(max(denom_sq, 1e-6))

    z_stat = (sr_hat - sr_0) * np.sqrt(float(t_len - 1)) / denom
    dsr_prob = float(norm.cdf(z_stat))
    return float(np.clip(dsr_prob, 0.0, 1.0))
