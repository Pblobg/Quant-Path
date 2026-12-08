"""Ornstein-Uhlenbeck calibration, ADF stationarity testing, and 2D Kalman stat-arb.

Physics-to-quant bridge
-----------------------
- The Ornstein-Uhlenbeck (OU) SDE ``dX_t = kappa (theta - X_t) dt + sigma dW_t``
  is the exact overdamped Langevin equation for a Brownian particle trapped in a
  harmonic restoring potential ``U(x) = 1/2 kappa (x - theta)^2``. Its relaxation
  half-life is ``tau_{1/2} = ln(2) / kappa``.
- In pairs trading, two non-stationary assets ``X_t, Y_t`` form a cointegrated
  spread ``u_t = Y_t - alpha_t - beta_t X_t``. When the hedge ratio ``beta_t``
  drifts slowly over time, a 2D Linear Kalman Filter recursively updates the
  posterior distribution over ``[alpha_t, beta_t]^T`` and produces standardized
  prediction innovations ``z_t = e_t / sqrt(F_t)`` for causal trading signals.
"""

from __future__ import annotations

import numpy as np

# MacKinnon (1994, 2010) asymptotic & finite-sample response-surface coefficients
# critical_value(T) = beta_inf + beta_1 / T + beta_2 / T^2
_MACKINNON_CV = {
    "n": {
        "1%": (-2.56574, -2.2358, -3.627),
        "5%": (-1.94100, -0.2686, -3.365),
        "10%": (-1.61682, 0.2656, -2.714),
    },
    "c": {
        "1%": (-3.43035, -6.5393, -16.786),
        "5%": (-2.86154, -2.8903, -4.234),
        "10%": (-2.56677, -1.5384, -2.809),
    },
    "ct": {
        "1%": (-3.95877, -9.0531, -28.428),
        "5%": (-3.41049, -4.3904, -9.036),
        "10%": (-3.12705, -2.5856, -3.925),
    },
}


def fit_ou_mle(series: np.ndarray, dt: float = 1.0 / 252.0) -> dict[str, float]:
    """Exact discrete-time Maximum Likelihood Estimation of an OU process.

    For ``X_{t+1} = c + phi * X_t + eps_t`` with ``phi = exp(-kappa * dt)``,
    maximizing the exact Gaussian transition log-likelihood yields closed-form
    estimates for ``(kappa, theta, sigma)`` and the mean-reversion half-life
    ``tau_{1/2} = ln(2) / kappa``.
    """
    x = np.asarray(series, dtype=np.float64)
    if x.ndim != 1 or x.size < 5:
        raise ValueError("`series` must be a 1D array with at least 5 observations.")

    x_prev = x[:-1]
    x_next = x[1:]
    n = x_prev.size

    sx = float(np.sum(x_prev))
    sy = float(np.sum(x_next))
    sxx = float(np.dot(x_prev, x_prev))
    sxy = float(np.dot(x_prev, x_next))

    denom = n * sxx - sx * sx
    if denom <= 0.0:
        raise ValueError("Constant series cannot be calibrated to an OU process.")

    phi = (n * sxy - sx * sy) / denom
    c = (sy - phi * sx) / n
    resid = x_next - (c + phi * x_prev)
    var_eps = float(np.dot(resid, resid) / n)

    if 0.0 < phi < 1.0:
        kappa = float(-np.log(phi) / dt)
        theta = float(c / (1.0 - phi))
        sigma = float(np.sqrt(max(var_eps, 1e-18) * 2.0 * kappa / (1.0 - phi**2)))
        half_life = float(np.log(2.0) / kappa)
        sigma_eq = float(sigma / np.sqrt(2.0 * kappa))
    else:
        kappa = float("nan")
        theta = float(np.mean(x))
        sigma = float(np.sqrt(max(var_eps, 0.0) / dt))
        half_life = float("inf")
        sigma_eq = float("inf")

    ll = float(-0.5 * n * (np.log(2.0 * np.pi * max(var_eps, 1e-18)) + 1.0))

    return {
        "kappa": kappa,
        "theta": theta,
        "sigma": sigma,
        "half_life": half_life,
        "phi": float(phi),
        "intercept": float(c),
        "sigma_eq": sigma_eq,
        "log_likelihood": ll,
    }


def fit_ou_ar1(series: np.ndarray, dt: float = 1.0 / 252.0) -> dict[str, float]:
    """Calibrate OU parameters via AR(1) OLS regression (equivalent to Gaussian MLE)."""
    x = np.asarray(series, dtype=np.float64)
    if x.ndim != 1 or x.size < 5:
        raise ValueError("`series` must be a 1D array with at least 5 observations.")

    x_prev = x[:-1]
    x_next = x[1:]
    design = np.column_stack([np.ones_like(x_prev), x_prev])
    coef, _, _, _ = np.linalg.lstsq(design, x_next, rcond=None)
    c, phi = float(coef[0]), float(coef[1])

    resid = x_next - design @ coef
    dof = max(x_prev.size - 2, 1)
    var_eps = float(np.dot(resid, resid) / dof)

    if 0.0 < phi < 1.0:
        kappa = float(-np.log(phi) / dt)
        theta = float(c / (1.0 - phi))
        sigma = float(np.sqrt(max(var_eps, 1e-18) * 2.0 * kappa / (1.0 - phi**2)))
        half_life = float(np.log(2.0) / kappa)
        sigma_eq = float(sigma / np.sqrt(2.0 * kappa))
    else:
        kappa = float("nan")
        theta = float(np.mean(x))
        sigma = float(np.sqrt(max(var_eps, 0.0) / dt))
        half_life = float("inf")
        sigma_eq = float("inf")

    return {
        "kappa": kappa,
        "theta": theta,
        "sigma": sigma,
        "half_life": half_life,
        "phi": phi,
        "intercept": c,
        "sigma_eq": sigma_eq,
    }


def adf_test(
    series: np.ndarray,
    max_lags: int | None = None,
    trend: str = "c",
    autolag: str | None = "AIC",
) -> dict[str, object]:
    """From-scratch Augmented Dickey-Fuller (ADF) unit-root stationarity test.

    Estimates the regression:
        ``dy_t = deterministic + gamma * y_{t-1} + sum_{i=1}^p delta_i * dy_{t-i} + eps_t``
    and tests ``H_0: gamma = 0`` (unit root / non-stationary) against ``H_1: gamma < 0``
    (stationary) using MacKinnon (1994/2010) critical values.
    """
    if trend not in _MACKINNON_CV:
        raise ValueError(f"trend must be one of {tuple(_MACKINNON_CV)}, got {trend!r}.")

    y = np.asarray(series, dtype=np.float64)
    n = y.size
    if n < 20:
        raise ValueError("ADF test requires at least 20 observations.")

    dy = np.diff(y)
    default_max = max(0, min(int(np.floor(12.0 * (n / 100.0) ** 0.25)), (n - 10) // 3))
    p_max = default_max if max_lags is None else int(max_lags)
    p_max = max(0, min(p_max, n - 10))

    def _fit_for_lag(p: int, start_idx: int) -> tuple[float, float, float, int]:
        y_dep = dy[start_idx:]
        n_eff = y_dep.size
        cols = [y[start_idx : n - 1]]
        for lag in range(1, p + 1):
            cols.append(dy[start_idx - lag : (n - 1) - lag])
        if trend in ("c", "ct"):
            cols.append(np.ones(n_eff, dtype=np.float64))
        if trend == "ct":
            cols.append(np.arange(1, n_eff + 1, dtype=np.float64))

        X = np.column_stack(cols)
        k_params = X.shape[1]
        beta, _, _, _ = np.linalg.lstsq(X, y_dep, rcond=None)
        resid = y_dep - X @ beta
        rss = float(np.dot(resid, resid))
        sigma2 = rss / max(n_eff - k_params, 1)

        xtx_inv = np.linalg.pinv(X.T @ X)
        se_gamma = float(np.sqrt(max(sigma2 * xtx_inv[0, 0], 1e-18)))
        t_stat = float(beta[0] / se_gamma)
        aic = float(n_eff * np.log(max(rss / n_eff, 1e-18)) + 2.0 * k_params)
        return t_stat, float(beta[0]), aic, n_eff

    if autolag is not None and autolag.upper() == "AIC":
        best_aic = np.inf
        best_p = 0
        for p in range(0, p_max + 1):
            _, _, aic, _ = _fit_for_lag(p, start_idx=p_max)
            if aic < best_aic:
                best_aic = aic
                best_p = p
    else:
        best_p = p_max

    t_stat, gamma_hat, aic_val, n_eff = _fit_for_lag(best_p, start_idx=best_p)

    cvs = {}
    for level, (b_inf, b1, b2) in _MACKINNON_CV[trend].items():
        cvs[level] = float(b_inf + b1 / n_eff + b2 / (n_eff**2))

    return {
        "adf_stat": t_stat,
        "gamma": gamma_hat,
        "lags_used": int(best_p),
        "n_obs": int(n_eff),
        "aic": aic_val,
        "critical_values": cvs,
        "is_stationary_1pct": bool(t_stat < cvs["1%"]),
        "is_stationary_5pct": bool(t_stat < cvs["5%"]),
        "is_stationary_10pct": bool(t_stat < cvs["10%"]),
    }


def ols_static_hedge_ratio(
    x: np.ndarray,
    y: np.ndarray,
    train_end: int | None = None,
) -> dict[str, object]:
    """Fit a static OLS hedge ratio ``y = alpha + beta * x + spread``.

    Notes
    -----
    When ``train_end is None`` (default), ``(alpha, beta, spread_mean, spread_std)``
    are estimated on the **full** sample ``x, y``. Passing the resulting full-sample
    ``z_score`` directly into a backtest over the same window introduces lookahead
    bias. For strictly causal out-of-sample evaluation, pass an explicit integer
    ``train_end`` and evaluate / backtest strictly on ``[train_end:]`` (e.g. via
    ``backtest_pair_strategy(..., warmup=train_end)``).
    """
    x_arr = np.asarray(x, dtype=np.float64)
    y_arr = np.asarray(y, dtype=np.float64)
    end = x_arr.size if train_end is None else int(train_end)
    if end < 2 or end > x_arr.size:
        raise ValueError(f"`train_end` must satisfy 2 <= train_end <= {x_arr.size}, got {end}.")

    design = np.column_stack([np.ones(end), x_arr[:end]])
    coef, _, _, _ = np.linalg.lstsq(design, y_arr[:end], rcond=None)
    alpha, beta = float(coef[0]), float(coef[1])

    spread = y_arr - (alpha + beta * x_arr)
    train_spread = spread[:end]
    spread_mean = float(np.mean(train_spread))
    spread_std = float(np.std(train_spread, ddof=1))
    z_score = (spread - spread_mean) / max(spread_std, 1e-12)

    return {
        "alpha": alpha,
        "beta": beta,
        "beta_series": np.full_like(x_arr, beta),
        "spread": spread,
        "z_score": z_score,
        "spread_mean": spread_mean,
        "spread_std": spread_std,
    }


def kalman_hedge_ratio(
    x: np.ndarray,
    y: np.ndarray,
    delta: float = 1e-4,
    obs_var: float = 1.0,
    Q: np.ndarray | None = None,
    initial_state: np.ndarray | None = None,
    initial_cov: np.ndarray | None = None,
) -> dict[str, np.ndarray]:
    """Online 2D Linear Kalman Filter tracking dynamic state ``[alpha_t, beta_t]^T``.

    State-space equations:
        State transition:  ``theta_t = theta_{t-1} + w_t,   w_t ~ N(0, Q)``
        Observation model: ``y_t = [1, x_t] @ theta_t + v_t, v_t ~ N(0, R)``

    Uses the numerically stable Joseph covariance update form and produces the
    one-step-ahead standardized innovation ``z_t = e_t / sqrt(F_t)``.
    """
    x_arr = np.asarray(x, dtype=np.float64)
    y_arr = np.asarray(y, dtype=np.float64)
    n = x_arr.size
    if y_arr.size != n:
        raise ValueError("`x` and `y` must have equal length.")

    if Q is None:
        q_val = delta / (1.0 - delta)
        Q_mat = np.array([[q_val, 0.0], [0.0, q_val]], dtype=np.float64)
    else:
        Q_mat = np.asarray(Q, dtype=np.float64)

    R = float(obs_var)
    state = np.zeros(2, dtype=np.float64) if initial_state is None else np.asarray(initial_state, dtype=np.float64).copy()
    P = np.eye(2, dtype=np.float64) * 10.0 if initial_cov is None else np.asarray(initial_cov, dtype=np.float64).copy()
    eye2 = np.eye(2, dtype=np.float64)

    alpha_hist = np.empty(n, dtype=np.float64)
    beta_hist = np.empty(n, dtype=np.float64)
    innovation = np.empty(n, dtype=np.float64)
    innovation_var = np.empty(n, dtype=np.float64)
    z_score = np.empty(n, dtype=np.float64)
    y_pred = np.empty(n, dtype=np.float64)
    state_cov = np.empty((n, 2, 2), dtype=np.float64)

    for t in range(n):
        # Predict step
        P_pred = P + Q_mat
        H = np.array([1.0, x_arr[t]], dtype=np.float64)

        # Innovation (one-step-ahead prediction error)
        pred_y = float(H @ state)
        e_t = float(y_arr[t] - pred_y)
        F_t = float(H @ P_pred @ H + R)

        # Kalman gain & Joseph-form covariance update
        K = (P_pred @ H) / F_t
        state = state + K * e_t
        I_KH = eye2 - np.outer(K, H)
        P = I_KH @ P_pred @ I_KH.T + R * np.outer(K, K)

        alpha_hist[t] = state[0]
        beta_hist[t] = state[1]
        y_pred[t] = pred_y
        innovation[t] = e_t
        innovation_var[t] = F_t
        z_score[t] = e_t / np.sqrt(max(F_t, 1e-18))
        state_cov[t] = P

    return {
        "alpha": alpha_hist,
        "beta": beta_hist,
        "y_pred": y_pred,
        "innovation": innovation,
        "innovation_var": innovation_var,
        "z_score": z_score,
        "state_cov": state_cov,
    }


def backtest_pair_strategy(
    x: np.ndarray,
    y: np.ndarray,
    beta: np.ndarray,
    z_score: np.ndarray,
    entry_z: float = 1.5,
    exit_z: float = 0.25,
    stop_z: float | None = 4.5,
    cost_bps: float = 5.0,
    warmup: int = 30,
    annualization: int = 252,
) -> dict[str, object]:
    """Causal beta/spread-neutral (unit gross notional) pair-trading backtester net of bid-ask costs.

    At close ``t``, given innovation ``z_t`` and dynamic hedge ratio ``beta_t``:
    - Long spread (``+1``): long ``Y``, short ``beta_t * X`` when ``z_t < -entry_z``
      (and ``|z_t| < stop_z`` if ``stop_z`` is set).
    - Short spread (``-1``): short ``Y``, long ``beta_t * X`` when ``z_t > entry_z``
      (and ``|z_t| < stop_z`` if ``stop_z`` is set).
    - Exit to flat (``0``) when ``|z_t| <= exit_z``, on zero crossing, or on
      stop-loss ``|z_t| >= stop_z``. After a stop-loss exit, re-entry stays blocked
      in a cooldown state until ``|z_t| <= exit_z`` or the spread crosses zero.

    Holdings are scaled to unit gross capital ``|h_y * y_t| + |h_x * x_t| = |signal_t|``
    (note: this is beta/spread-neutral rather than strictly dollar-neutral whenever
    ``alpha_t != 0`` or the spread residual is nonzero) and earn return strictly
    over the subsequent bar ``t -> t + 1``.
    """
    x_arr = np.asarray(x, dtype=np.float64)
    y_arr = np.asarray(y, dtype=np.float64)
    beta_arr = np.asarray(beta, dtype=np.float64)
    z_arr = np.asarray(z_score, dtype=np.float64)
    n = x_arr.size

    cost_rate = cost_bps * 1e-4
    signal = np.zeros(n, dtype=np.float64)
    h_y = np.zeros(n, dtype=np.float64)
    h_x = np.zeros(n, dtype=np.float64)

    pos = 0.0
    stopped_side = 0.0
    n_trades = 0
    for t in range(warmup, n):
        z = z_arr[t]
        prev_pos = pos

        if stopped_side != 0.0:
            if (
                abs(z) <= exit_z
                or (stopped_side == 1.0 and z >= 0.0)
                or (stopped_side == -1.0 and z <= 0.0)
            ):
                stopped_side = 0.0

        if pos == 0.0:
            within_stop = stop_z is None or abs(z) < stop_z
            if stopped_side == 0.0 and within_stop:
                if z < -entry_z:
                    pos = 1.0
                elif z > entry_z:
                    pos = -1.0
        else:
            if abs(z) <= exit_z or (pos == 1.0 and z >= 0.0) or (pos == -1.0 and z <= 0.0):
                pos = 0.0
            elif stop_z is not None and abs(z) >= stop_z:
                stopped_side = pos
                pos = 0.0

        if pos != prev_pos:
            n_trades += 1
        signal[t] = pos

        if pos != 0.0:
            gross_notional = abs(y_arr[t]) + abs(beta_arr[t] * x_arr[t])
            if gross_notional > 0.0:
                h_y[t] = pos / gross_notional
                h_x[t] = -pos * beta_arr[t] / gross_notional

    gross_ret = np.zeros(n, dtype=np.float64)
    tx_cost = np.zeros(n, dtype=np.float64)
    turnover = np.zeros(n, dtype=np.float64)

    for t in range(1, n):
        # Position chosen at t-1 earns price change from t-1 to t
        gross_ret[t] = h_y[t - 1] * (y_arr[t] - y_arr[t - 1]) + h_x[t - 1] * (x_arr[t] - x_arr[t - 1])
        # Rebalancing cost incurred when moving from holdings at t-1 to holdings at t
        to_t = abs(h_y[t] - h_y[t - 1]) * abs(y_arr[t]) + abs(h_x[t] - h_x[t - 1]) * abs(x_arr[t])
        turnover[t] = to_t
        tx_cost[t] = cost_rate * to_t

    net_ret = gross_ret - tx_cost
    equity = np.cumprod(1.0 + net_ret)
    running_max = np.maximum.accumulate(equity)
    drawdown = (equity - running_max) / np.maximum(running_max, 1e-12)

    active_ret = net_ret[warmup:]
    ann_return = float(np.mean(active_ret) * annualization)
    ann_vol = float(np.std(active_ret, ddof=1) * np.sqrt(annualization))
    sharpe = float(ann_return / ann_vol) if ann_vol > 1e-12 else 0.0

    gross_active = gross_ret[warmup:]
    gross_vol = float(np.std(gross_active, ddof=1) * np.sqrt(annualization))
    gross_sharpe = float(np.mean(gross_active) * annualization / gross_vol) if gross_vol > 1e-12 else 0.0

    return {
        "signal": signal,
        "gross_returns": gross_ret,
        "net_returns": net_ret,
        "tx_costs": tx_cost,
        "turnover": turnover,
        "equity_curve": equity,
        "drawdown": drawdown,
        "total_return": float(equity[-1] - 1.0),
        "ann_return": ann_return,
        "ann_vol": ann_vol,
        "sharpe": sharpe,
        "gross_sharpe": gross_sharpe,
        "max_drawdown": float(np.min(drawdown)),
        "total_trades": int(n_trades),
        "total_turnover": float(np.sum(turnover)),
        "total_tx_cost": float(np.sum(tx_cost)),
        "pct_time_in_market": float(np.mean(signal[warmup:] != 0.0)),
    }
