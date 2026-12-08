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


def default_newey_west_lag(horizon: int = 5, n_obs: int | None = None) -> int:
    """Choose Bartlett truncation lag for overlapping h-day forecast evaluation.

    An h-day overlapping forward return series induces an MA(h - 1) overlap
    structure. Truncating a Bartlett kernel at L = h - 1 severely downweights
    active lags 1..h-1 (underestimating LRV by ~32% and inflating t-stats by
    ~20% for h=5). Using L = 3*(h - 1) (e.g. L=12 for h=5) aligns Newey-West
    closely with exact Hansen-Hodrick MA(h - 1) standard errors while preserving
    guaranteed positive semi-definiteness.
    """
    if horizon <= 1:
        return 0
    lag = 3 * (horizon - 1)
    if n_obs is not None:
        nw_auto = int(np.floor(4.0 * (max(n_obs, 1) / 100.0) ** (2.0 / 9.0)))
        lag = max(lag, nw_auto)
        lag = min(lag, max(n_obs - 2, 0))
    return int(max(lag, 0))


def newey_west_tstat(series: np.ndarray, max_lag: int | None = None) -> float:
    """Newey-West HAC t-statistic for the mean of an autocorrelated series.

    Uses Bartlett weights w_l = 1 - l / (L + 1) and divisor n for guaranteed
    positive semi-definiteness. When `max_lag` is None, applies the standard
    Newey-West plug-in bandwidth floor(4 * (n / 100)^(2/9)).
    """
    x = series[np.isfinite(series)]
    n = len(x)
    if n < 5:
        return 0.0
    if max_lag is None:
        max_lag = max(int(np.floor(4.0 * (n / 100.0) ** (2.0 / 9.0))), 1)
    mu = float(np.mean(x))
    xc = x - mu
    gamma0 = float(np.dot(xc, xc)) / float(n)
    lrv = gamma0
    lags = min(max(int(max_lag), 0), n - 2)
    for lag in range(1, lags + 1):
        w = 1.0 - float(lag) / float(lags + 1)
        cov_l = float(np.dot(xc[lag:], xc[:-lag])) / float(n)
        lrv += 2.0 * w * cov_l
    se = np.sqrt(max(lrv, 1e-16) / float(n))
    return float(mu / se)


def hansen_hodrick_tstat(series: np.ndarray, overlap_lag: int = 4) -> float:
    """Reference Hansen-Hodrick equal-weight MA(overlap_lag) t-statistic.

    Note: unlike Newey-West Bartlett weights, equal weights are not guaranteed
    PSD in small samples; if LRV dips below 0.25 * gamma0, falls back to
    Newey-West with lag = 3 * overlap_lag.
    """
    x = series[np.isfinite(series)]
    n = len(x)
    if n < 5:
        return 0.0
    mu = float(np.mean(x))
    xc = x - mu
    gamma0 = float(np.dot(xc, xc)) / float(n)
    lags = min(max(int(overlap_lag), 0), n - 2)
    lrv = gamma0
    for lag in range(1, lags + 1):
        cov_l = float(np.dot(xc[lag:], xc[:-lag])) / float(n)
        lrv += 2.0 * cov_l
    if lrv <= 0.25 * gamma0:
        return newey_west_tstat(x, max_lag=max(3 * lags, 1))
    se = np.sqrt(max(lrv, 1e-16) / float(n))
    return float(mu / se)


def compute_ic_stats(
    daily_ics: np.ndarray,
    horizon: int = 5,
    max_lag: int | None = None,
) -> Dict[str, float]:
    """Compute Mean Rank IC, daily ICIR, Newey-West HAC t-stat, and HH reference."""
    valid = daily_ics[np.isfinite(daily_ics)]
    if len(valid) < 3:
        return {
            "meanRankIC": 0.0,
            "icir": 0.0,
            "icTStat": 0.0,
            "hacLag": 0.0,
            "hhTStat": 0.0,
        }
    mean_ic = float(np.mean(valid))
    std_ic = float(np.std(valid, ddof=1))
    icir = float(mean_ic / std_ic) if std_ic > 1e-12 else 0.0
    lag = default_newey_west_lag(horizon=horizon, n_obs=len(valid)) if max_lag is None else int(max_lag)
    tstat = newey_west_tstat(valid, max_lag=lag)
    hh_tstat = hansen_hodrick_tstat(valid, overlap_lag=max(horizon - 1, 0))
    return {
        "meanRankIC": mean_ic,
        "icir": icir,
        "icTStat": tstat,
        "hacLag": float(lag),
        "hhTStat": hh_tstat,
    }


def _build_lagged_single_day_returns(returns: np.ndarray, lag: int) -> np.ndarray:
    """Align single-day forward return r_{t + lag} at decision date t."""
    n_days, n_assets = returns.shape
    out = np.full((n_days, n_assets), np.nan, dtype=np.float64)
    if 0 < lag < n_days:
        out[:-lag] = returns[lag:]
    return out


def compute_ic_decay(
    preds_ridge: np.ndarray,
    preds_gbdt: np.ndarray,
    preds_ensemble: np.ndarray,
    returns: np.ndarray,
    eval_indices: np.ndarray,
    horizons: Sequence[int] = (1, 2, 5, 10, 20),
    mode: str = "marginal",
) -> List[Dict[str, float]]:
    """Compute Mean Rank IC across forward lags/horizons k in {1, 2, 5, 10, 20}.

    Parameters
    ----------
    mode : {"marginal", "cumulative", "both"}
        - "marginal" (default): true signal decay IC(s_t, r_{t+k}) on single-day
          return at forward lag k.
        - "cumulative": compounded multi-day forward return IC(s_t, r_{t+1..t+h}).
        - "both": returns marginal IC in `ridgeIC`/`gbdtIC`/`ensembleIC` plus
          cumulative IC in `cumRidgeIC`/`cumGbdtIC`/`cumEnsembleIC`.
    """
    if mode not in ("marginal", "cumulative", "both"):
        raise ValueError(f"Unsupported IC decay mode {mode!r}; expected marginal/cumulative/both.")
    decay_rows: List[Dict[str, float]] = []
    for h in horizons:
        h_int = int(h)
        if mode in ("marginal", "both"):
            lag_r = _build_lagged_single_day_returns(returns, lag=h_int)
            ic_rm = compute_daily_rank_ic(preds_ridge, lag_r, eval_indices)
            ic_gm = compute_daily_rank_ic(preds_gbdt, lag_r, eval_indices)
            ic_em = compute_daily_rank_ic(preds_ensemble, lag_r, eval_indices)
            m_r = float(np.nanmean(ic_rm)) if np.any(np.isfinite(ic_rm)) else 0.0
            m_g = float(np.nanmean(ic_gm)) if np.any(np.isfinite(ic_gm)) else 0.0
            m_e = float(np.nanmean(ic_em)) if np.any(np.isfinite(ic_em)) else 0.0
        if mode in ("cumulative", "both"):
            fwd_h = build_forward_returns(returns, horizon=h_int, cross_section_demean=False)
            ic_rc = compute_daily_rank_ic(preds_ridge, fwd_h, eval_indices)
            ic_gc = compute_daily_rank_ic(preds_gbdt, fwd_h, eval_indices)
            ic_ec = compute_daily_rank_ic(preds_ensemble, fwd_h, eval_indices)
            c_r = float(np.nanmean(ic_rc)) if np.any(np.isfinite(ic_rc)) else 0.0
            c_g = float(np.nanmean(ic_gc)) if np.any(np.isfinite(ic_gc)) else 0.0
            c_e = float(np.nanmean(ic_ec)) if np.any(np.isfinite(ic_ec)) else 0.0

        if mode == "marginal":
            decay_rows.append({"horizon": h_int, "ridgeIC": m_r, "gbdtIC": m_g, "ensembleIC": m_e})
        elif mode == "cumulative":
            decay_rows.append({"horizon": h_int, "ridgeIC": c_r, "gbdtIC": c_g, "ensembleIC": c_e})
        else:
            decay_rows.append(
                {
                    "horizon": h_int,
                    "ridgeIC": m_r,
                    "gbdtIC": m_g,
                    "ensembleIC": m_e,
                    "cumRidgeIC": c_r,
                    "cumGbdtIC": c_g,
                    "cumEnsembleIC": c_e,
                }
            )
    return decay_rows


def compute_max_drawdown(daily_returns: np.ndarray) -> float:
    """Compute maximum peak-to-trough drawdown from initial NAV = 1.0 (negative float)."""
    if len(daily_returns) == 0:
        return 0.0
    equity = np.concatenate(([1.0], np.cumprod(1.0 + daily_returns)))
    peak = np.maximum.accumulate(np.maximum(equity, 1e-12))
    dd = equity / peak - 1.0
    return float(np.min(dd))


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


def compute_deflated_sharpe_diagnostics(
    daily_net_returns: np.ndarray,
    trial_daily_sharpes: Sequence[float],
) -> Dict[str, float]:
    """Full Bailey & Lopez de Prado (2014) Deflated Sharpe Ratio diagnostics.

    Computes P(true SR > E[max SR_0]) using:
    1. Non-annualized daily Sharpe, sample skewness (gamma_3), and Pearson
       kurtosis (gamma_4; 3.0 for Gaussian).
    2. Sample variance across strictly real evaluated trial Sharpe ratios,
       lower-bounded by the exact Gaussian null sampling variance 1 / T so
       SR_0 cannot degenerate to zero on tightly clustered trials.
    3. Extreme Value Theory expected maximum under H_0:
       SR_0 = std_SR * ((1 - gamma_EM) * Phi^{-1}(1 - 1/N)
                        + gamma_EM * Phi^{-1}(1 - 1/(N * e))).
    """
    r = daily_net_returns[np.isfinite(daily_net_returns)]
    t_len = len(r)
    if t_len < 10:
        return {
            "dsrProb": 0.0,
            "nTrials": 0.0,
            "dailySharpe": 0.0,
            "annSharpe": 0.0,
            "skewness": 0.0,
            "pearsonKurtosis": 3.0,
            "rawTrialVarDaily": 0.0,
            "trialVarDaily": 0.0,
            "sr0Daily": 0.0,
            "sr0Ann": 0.0,
            "zStat": 0.0,
            "usedVarianceFloor": 0.0,
        }

    sd = float(np.std(r, ddof=1))
    if sd < 1e-12:
        return {
            "dsrProb": 0.0,
            "nTrials": 0.0,
            "dailySharpe": 0.0,
            "annSharpe": 0.0,
            "skewness": 0.0,
            "pearsonKurtosis": 3.0,
            "rawTrialVarDaily": 0.0,
            "trialVarDaily": 0.0,
            "sr0Daily": 0.0,
            "sr0Ann": 0.0,
            "zStat": 0.0,
            "usedVarianceFloor": 0.0,
        }

    sr_hat = float(np.mean(r) / sd)  # non-annualized daily Sharpe
    g3 = float(skew(r, bias=False))
    # scipy kurtosis(fisher=False) returns Pearson kurtosis (3.0 for Gaussian)
    g4 = float(kurtosis(r, fisher=False, bias=False))

    trials = np.asarray(trial_daily_sharpes, dtype=np.float64)
    trials = trials[np.isfinite(trials)]
    n_trials = max(len(trials), 2)

    null_floor = 1.0 / float(t_len)
    # Cross-sectional variance of trial Sharpe ratios (non-annualized daily units)
    raw_var_sr = float(np.var(trials, ddof=1)) if len(trials) >= 2 else null_floor
    # Lower-bound variance by standard null sampling variance 1/T so SR0 is never trivial
    used_floor = raw_var_sr < null_floor
    var_sr = max(raw_var_sr, null_floor)
    std_sr = float(np.sqrt(var_sr))

    # Expected maximum daily Sharpe under H0 (Extreme Value Theory approximation)
    z1 = float(norm.ppf(1.0 - 1.0 / float(n_trials)))
    z2 = float(norm.ppf(1.0 - 1.0 / (float(n_trials) * np.e)))
    sr_0 = std_sr * ((1.0 - EULER_MASCHERONI) * z1 + EULER_MASCHERONI * z2)

    denom_sq = 1.0 - g3 * sr_hat + ((g4 - 1.0) / 4.0) * (sr_hat ** 2)
    denom = float(np.sqrt(max(denom_sq, 1e-6)))

    z_stat = (sr_hat - sr_0) * float(np.sqrt(float(t_len - 1))) / denom
    dsr_prob = float(np.clip(norm.cdf(z_stat), 0.0, 1.0))
    return {
        "dsrProb": dsr_prob,
        "nTrials": float(n_trials),
        "dailySharpe": sr_hat,
        "annSharpe": sr_hat * float(np.sqrt(252.0)),
        "skewness": g3,
        "pearsonKurtosis": g4,
        "rawTrialVarDaily": raw_var_sr,
        "trialVarDaily": var_sr,
        "sr0Daily": sr_0,
        "sr0Ann": sr_0 * float(np.sqrt(252.0)),
        "zStat": z_stat,
        "usedVarianceFloor": 1.0 if used_floor else 0.0,
    }


def compute_deflated_sharpe_ratio(
    daily_net_returns: np.ndarray,
    trial_daily_sharpes: Sequence[float],
) -> float:
    """Bailey & Lopez de Prado (2014) Deflated Sharpe Ratio (DSR) probability.

    Computes P(true SR > E[max SR_0]) accounting for:
    1. Sample skewness (gamma_3) and Pearson kurtosis (gamma_4)
    2. Multiple testing across M_trials real evaluated strategy/model specifications.

    Returns
    -------
    float in [0.0, 1.0]
        Probability that the observed Sharpe ratio exceeds the expected
        maximum false-discovery Sharpe ratio under the null.
    """
    return compute_deflated_sharpe_diagnostics(daily_net_returns, trial_daily_sharpes)["dsrProb"]
