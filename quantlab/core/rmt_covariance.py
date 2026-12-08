"""Random Matrix Theory covariance cleaning, Ledoit-Wolf shrinkage, and portfolio solvers.

Physics-to-quant bridge
-----------------------
In high-dimensional portfolios (N assets, T observations, aspect ratio q = N / T),
the empirical correlation matrix is a noisy Wishart matrix. Random Matrix Theory
(Marchenko-Pastur law, 1967) predicts that pure i.i.d. noise eigenvalues lie inside
``[lambda_-, lambda_+] = sigma^2 * (1 +/- sqrt(q))^2``. Eigenmodes inside the bulk
are indistinguishable from random noise and severely inflate the condition number
and out-of-sample variance of Markowitz portfolios. Constant-Residual Eigenvalue
Clipping replaces bulk eigenvalues by their mean while preserving ``Tr(C) = N``,
positive-definiteness, and unit diagonal.
"""

from __future__ import annotations

import numpy as np
from scipy.optimize import minimize


def marchenko_pastur_bounds(q: float, sigma2: float = 1.0) -> tuple[float, float]:
    """Return lower and upper Marchenko-Pastur bulk edges ``(lambda_-, lambda_+)``.

    Parameters
    ----------
    q : float
        Aspect ratio ``N / T`` (number of assets divided by number of observations).
    sigma2 : float
        Variance of the pure noise bulk (1.0 for standardized correlation matrices).
    """
    if q <= 0.0:
        raise ValueError("Aspect ratio q = N / T must be strictly positive.")
    sqrt_q = np.sqrt(q)
    lam_minus = float(sigma2 * (1.0 - sqrt_q) ** 2)
    lam_plus = float(sigma2 * (1.0 + sqrt_q) ** 2)
    return lam_minus, lam_plus


def marchenko_pastur_pdf(
    x: np.ndarray | float,
    q: float,
    sigma2: float = 1.0,
) -> np.ndarray:
    """Evaluate the continuous Marchenko-Pastur eigenvalue spectral density."""
    lam_minus, lam_plus = marchenko_pastur_bounds(q=q, sigma2=sigma2)
    x_arr = np.asarray(x, dtype=np.float64)
    pdf = np.zeros_like(x_arr, dtype=np.float64)
    inside = (x_arr >= lam_minus) & (x_arr <= lam_plus) & (x_arr > 0.0)
    if np.any(inside):
        xi = x_arr[inside]
        pdf[inside] = np.sqrt(np.maximum((lam_plus - xi) * (xi - lam_minus), 0.0)) / (
            2.0 * np.pi * sigma2 * q * xi
        )
    return pdf


def sample_correlation_and_vol(
    returns: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Compute sample covariance, correlation matrix, and per-asset volatilities."""
    r = np.asarray(returns, dtype=np.float64)
    if r.ndim != 2:
        raise ValueError("`returns` must be a 2D array of shape (T, N).")
    cov = np.cov(r, rowvar=False, ddof=1)
    std = np.sqrt(np.maximum(np.diag(cov), 1e-18))
    corr = cov / np.outer(std, std)
    corr = 0.5 * (corr + corr.T)
    np.fill_diagonal(corr, 1.0)
    return cov, corr, std


def rmt_clip_correlation(
    corr: np.ndarray,
    n_obs: int,
    sigma2: float | None = 1.0,
    fit_sigma2: bool = False,
) -> dict[str, object]:
    """Clean an empirical correlation matrix via Constant-Residual Eigenvalue Clipping.

    Eigenvalues ``<= lambda_+`` are classified as Marchenko-Pastur noise and
    replaced by their average so that trace is preserved. After reconstructing
    the cleaned matrix, symmetric diagonal normalization ``D^{-1/2} C D^{-1/2}``
    enforces an exact unit diagonal, exact ``Tr(C_clean) = N``, symmetry, and
    strict positive definiteness.
    """
    C = np.asarray(corr, dtype=np.float64)
    C = 0.5 * (C + C.T)
    n_assets = C.shape[0]
    q = n_assets / float(n_obs)

    eigvals, eigvecs = np.linalg.eigh(C)
    # Sort descending for clarity
    order = np.argsort(eigvals)[::-1]
    eigvals = eigvals[order]
    eigvecs = eigvecs[:, order]

    base_sigma2 = 1.0 if sigma2 is None else float(sigma2)
    eff_sigma2 = base_sigma2
    if fit_sigma2:
        # Self-consistent noise variance estimated as the mean of the (N - K) bulk modes,
        # avoiding the downward N / (N - K) bias of subtracting full signal eigenvalues from N.
        for _ in range(10):
            _, lam_plus_iter = marchenko_pastur_bounds(q=q, sigma2=eff_sigma2)
            signal_mask = eigvals > lam_plus_iter
            n_sig = int(np.sum(signal_mask))
            if n_sig == 0:
                eff_sigma2 = base_sigma2
                break
            if n_sig >= n_assets:
                eff_sigma2 = 1e-4
                break
            residual_trace = float(np.sum(eigvals[~signal_mask]))
            new_sigma2 = max(residual_trace / float(n_assets - n_sig), 1e-4)
            if abs(new_sigma2 - eff_sigma2) < 1e-8:
                eff_sigma2 = new_sigma2
                break
            eff_sigma2 = new_sigma2

    lam_minus, lam_plus = marchenko_pastur_bounds(q=q, sigma2=eff_sigma2)
    bulk_mask = eigvals <= lam_plus
    clipped_eigs = eigvals.copy()

    if np.any(bulk_mask):
        bulk_mean = float(np.mean(eigvals[bulk_mask]))
        # Guard against negative numerical noise in extreme q > 1 rank-deficient cases
        bulk_mean = max(bulk_mean, 1e-6)
        clipped_eigs[bulk_mask] = bulk_mean

    C_tilde = (eigvecs * clipped_eigs[None, :]) @ eigvecs.T
    C_tilde = 0.5 * (C_tilde + C_tilde.T)

    # Restore exact unit diagonal while preserving PSD & symmetry -> exact Tr(C) = N
    inv_sqrt_diag = 1.0 / np.sqrt(np.maximum(np.diag(C_tilde), 1e-18))
    C_clean = C_tilde * np.outer(inv_sqrt_diag, inv_sqrt_diag)
    C_clean = 0.5 * (C_clean + C_clean.T)
    np.fill_diagonal(C_clean, 1.0)

    clean_eigs = np.sort(np.linalg.eigvalsh(C_clean))[::-1]
    cond_raw = float(eigvals[0] / max(eigvals[-1], 1e-15))
    cond_clean = float(clean_eigs[0] / max(clean_eigs[-1], 1e-15))

    return {
        "corr_clean": C_clean,
        "raw_eigenvalues": eigvals,
        "clipped_eigenvalues": clipped_eigs,
        "clean_eigenvalues": clean_eigs,
        "lambda_minus": lam_minus,
        "lambda_plus": lam_plus,
        "sigma2_eff": eff_sigma2,
        "q": q,
        "n_signal_modes": int(np.sum(~bulk_mask)),
        "condition_number_raw": cond_raw,
        "condition_number_clean": cond_clean,
    }


def rmt_clean_covariance(
    returns: np.ndarray,
    fit_sigma2: bool = False,
) -> dict[str, object]:
    """Compute RMT-cleaned covariance matrix from a ``(T, N)`` return panel."""
    r = np.asarray(returns, dtype=np.float64)
    n_obs = r.shape[0]
    sample_cov, sample_corr, std = sample_correlation_and_vol(r)
    clipped = rmt_clip_correlation(sample_corr, n_obs=n_obs, fit_sigma2=fit_sigma2)

    cov_clean = clipped["corr_clean"] * np.outer(std, std)
    cov_clean = 0.5 * (cov_clean + cov_clean.T)

    return {
        "cov": cov_clean,
        "sample_cov": sample_cov,
        "sample_corr": sample_corr,
        "corr": clipped["corr_clean"],
        "std": std,
        "raw_eigenvalues": clipped["raw_eigenvalues"],
        "clean_eigenvalues": clipped["clean_eigenvalues"],
        "lambda_minus": clipped["lambda_minus"],
        "lambda_plus": clipped["lambda_plus"],
        "q": clipped["q"],
        "n_signal_modes": clipped["n_signal_modes"],
        "condition_number_raw": clipped["condition_number_raw"],
        "condition_number_clean": clipped["condition_number_clean"],
    }


def ledoit_wolf_shrinkage(returns: np.ndarray) -> dict[str, object]:
    """Analytical Ledoit-Wolf (2004) linear shrinkage toward scaled identity ``mu * I``."""
    r = np.asarray(returns, dtype=np.float64)
    T, N = r.shape
    X = r - np.mean(r, axis=0, keepdims=True)
    S = (X.T @ X) / T

    mu_target = float(np.trace(S) / N)
    target = mu_target * np.eye(N, dtype=np.float64)

    delta_sq = float(np.sum((S - target) ** 2) / N)

    # Efficient vectorized calculation of sum_t ||x_t x_t^T - S||_F^2
    # ||x_t x_t^T - S||_F^2 = ||x_t||^4 - 2 x_t^T S x_t + ||S||_F^2
    row_norm_sq = np.sum(X**2, axis=1)
    quad_term = np.sum((X @ S) * X, axis=1)
    s_frob_sq = float(np.sum(S**2))
    b_bar_sq = float(np.mean(row_norm_sq**2 - 2.0 * quad_term + s_frob_sq) / (N * T))

    b_sq = min(max(b_bar_sq, 0.0), delta_sq) if delta_sq > 0.0 else 0.0
    shrinkage = float(b_sq / delta_sq) if delta_sq > 1e-18 else 1.0

    cov_lw = shrinkage * target + (1.0 - shrinkage) * S
    cov_lw = 0.5 * (cov_lw + cov_lw.T)
    eigs = np.linalg.eigvalsh(cov_lw)
    cond = float(eigs[-1] / max(eigs[0], 1e-15))

    return {
        "cov": cov_lw,
        "shrinkage": shrinkage,
        "target_scale": mu_target,
        "condition_number": cond,
    }


def minimum_variance_weights(
    cov: np.ndarray,
    long_only: bool = False,
) -> np.ndarray:
    """Solve for the Global Minimum Variance (GMV) portfolio weights."""
    cov_arr = np.asarray(cov, dtype=np.float64)
    if cov_arr.ndim != 2 or cov_arr.shape[0] != cov_arr.shape[1] or cov_arr.shape[0] < 1:
        raise ValueError("`cov` must be a non-empty square 2D array.")
    Sigma = 0.5 * (cov_arr + cov_arr.T)
    n = Sigma.shape[0]
    ones = np.ones(n, dtype=np.float64)
    if n == 1:
        return ones.copy()

    if not long_only:
        try:
            inv_ones = np.linalg.solve(Sigma, ones)
        except np.linalg.LinAlgError:
            inv_ones = np.linalg.pinv(Sigma) @ ones
        denom = float(np.dot(ones, inv_ones))
        if not np.isfinite(denom) or abs(denom) <= 1e-18:
            raise ValueError("Covariance matrix does not admit a finite unconstrained GMV portfolio.")
        return inv_ones / denom

    # Rescale covariance to O(1) mean diagonal variance for scale-invariant SLSQP tolerances
    scale = float(np.trace(Sigma) / n)
    if scale <= 0.0:
        scale = float(np.max(np.abs(Sigma)))
    if scale <= 0.0:
        return ones / n
    Sigma_s = Sigma / scale

    w0 = ones / n

    def obj(w: np.ndarray) -> float:
        return float(w @ Sigma_s @ w)

    def grad(w: np.ndarray) -> np.ndarray:
        return 2.0 * (Sigma_s @ w)

    res = minimize(
        obj,
        w0,
        jac=grad,
        method="SLSQP",
        bounds=[(0.0, 1.0)] * n,
        constraints=[{"type": "eq", "fun": lambda w: float(np.sum(w) - 1.0), "jac": lambda w: ones}],
        options={"ftol": 1e-12, "maxiter": 500},
    )
    w = np.asarray(res.x, dtype=np.float64)
    feasible = (
        np.all(np.isfinite(w))
        and abs(float(np.sum(w)) - 1.0) <= 1e-6
        and float(np.min(w)) >= -1e-6
        and float(np.max(w)) <= 1.0 + 1e-6
    )
    if not res.success and not (res.status == 8 and feasible):
        raise RuntimeError(f"SLSQP failed in minimum_variance_weights: {res.message}")
    if not feasible:
        raise RuntimeError(
            f"SLSQP returned infeasible weights in minimum_variance_weights "
            f"(sum={float(np.sum(w)):.6f}, min={float(np.min(w)):.3e}, max={float(np.max(w)):.3e})."
        )
    w = np.clip(w, 0.0, 1.0)
    return w / float(np.sum(w))


def markowitz_turnover_weights(
    mu: np.ndarray,
    cov: np.ndarray,
    risk_aversion: float = 5.0,
    w_prev: np.ndarray | None = None,
    turnover_penalty: float = 0.0,
    long_only: bool = True,
    max_weight: float = 1.0,
) -> np.ndarray:
    """Solve turnover-penalized Markowitz mean-variance optimization.

    Minimizes:
        ``0.5 * risk_aversion * w^T Sigma w - mu^T w + turnover_penalty * ||w - w_prev||_1``
    subject to ``sum(w) = 1`` (and ``0 <= w_i <= max_weight`` if ``long_only``).
    The exact L1 turnover penalty is linearized via ``w - w_prev = u^+ - u^-``.
    """
    mu_arr = np.asarray(mu, dtype=np.float64)
    cov_arr = np.asarray(cov, dtype=np.float64)
    if mu_arr.ndim != 1 or mu_arr.size < 1:
        raise ValueError("`mu` must be a non-empty 1D array.")
    n = mu_arr.size
    if cov_arr.shape != (n, n):
        raise ValueError(f"`cov` must have shape ({n}, {n}), got {cov_arr.shape}.")
    if risk_aversion < 0.0:
        raise ValueError("`risk_aversion` must be non-negative.")
    if turnover_penalty < 0.0:
        raise ValueError("`turnover_penalty` must be non-negative.")
    if max_weight < 0.0:
        raise ValueError("`max_weight` must be non-negative.")

    lb = 0.0 if long_only else -float(max_weight)
    ub = float(max_weight)
    if n * ub < 1.0 - 1e-12 or n * lb > 1.0 + 1e-12:
        raise ValueError(
            f"Infeasible weight constraints: n={n} assets with bounds [{lb}, {ub}] "
            f"cannot satisfy sum(w) = 1."
        )

    Sigma = 0.5 * (cov_arr + cov_arr.T)
    ones = np.ones(n, dtype=np.float64)
    if w_prev is None:
        w_ref = ones / n
    else:
        w_ref = np.asarray(w_prev, dtype=np.float64)
        if w_ref.shape != (n,):
            raise ValueError(f"`w_prev` must have shape ({n},), got {w_ref.shape}.")

    # Ensure starting point is feasible even if w_prev violates current bounds/budget
    ref_feasible = (
        abs(float(np.sum(w_ref)) - 1.0) <= 1e-8
        and float(np.min(w_ref)) >= lb - 1e-8
        and float(np.max(w_ref)) <= ub + 1e-8
    )
    w0 = np.clip(w_ref, lb, ub) if ref_feasible else ones / n

    # Rescale objective to O(1) so daily and annualized inputs share consistent SLSQP precision
    cov_scale = abs(float(np.trace(Sigma) / n))
    if cov_scale <= 0.0:
        cov_scale = float(np.max(np.abs(Sigma)))
    obj_scale = max(
        float(risk_aversion) * cov_scale,
        float(np.max(np.abs(mu_arr))),
        float(turnover_penalty),
        1e-12,
    )
    lam_s = float(risk_aversion) / obj_scale
    mu_s = mu_arr / obj_scale
    pen_s = float(turnover_penalty) / obj_scale

    w_bounds = [(lb, ub)] * n

    if turnover_penalty <= 0.0:
        def obj_plain(w: np.ndarray) -> float:
            return float(0.5 * lam_s * (w @ Sigma @ w) - mu_s @ w)

        def grad_plain(w: np.ndarray) -> np.ndarray:
            return lam_s * (Sigma @ w) - mu_s

        res = minimize(
            obj_plain,
            w0,
            jac=grad_plain,
            method="SLSQP",
            bounds=w_bounds,
            constraints=[{"type": "eq", "fun": lambda w: float(np.sum(w) - 1.0), "jac": lambda w: ones}],
            options={"ftol": 1e-12, "maxiter": 500},
        )
        w = np.asarray(res.x, dtype=np.float64)
        feasible = (
            np.all(np.isfinite(w))
            and abs(float(np.sum(w)) - 1.0) <= 1e-6
            and float(np.min(w)) >= lb - 1e-6
            and float(np.max(w)) <= ub + 1e-6
        )
        if not res.success and not (res.status == 8 and feasible):
            raise RuntimeError(f"SLSQP failed in markowitz_turnover_weights: {res.message}")
        if not feasible:
            raise RuntimeError(
                f"SLSQP returned infeasible weights in markowitz_turnover_weights "
                f"(sum={float(np.sum(w)):.6f}, min={float(np.min(w)):.3e}, max={float(np.max(w)):.3e})."
            )
        return w

    # Epigraph split z = [w, u_plus, u_minus] in R^{3n}
    diff0 = w0 - w_ref
    z0 = np.concatenate([w0, np.maximum(diff0, 0.0), np.maximum(-diff0, 0.0)])
    bounds = w_bounds + [(0.0, None)] * (2 * n)

    def obj_l1(z: np.ndarray) -> float:
        w = z[:n]
        u_p = z[n : 2 * n]
        u_m = z[2 * n :]
        return float(
            0.5 * lam_s * (w @ Sigma @ w)
            - mu_s @ w
            + pen_s * np.sum(u_p + u_m)
        )

    def grad_l1(z: np.ndarray) -> np.ndarray:
        w = z[:n]
        gw = lam_s * (Sigma @ w) - mu_s
        gu = np.full(n, pen_s, dtype=np.float64)
        return np.concatenate([gw, gu, gu])

    # Linear equality constraints: sum(w) = 1 and w - u_p + u_m = w_ref
    A_eq = np.zeros((n + 1, 3 * n), dtype=np.float64)
    A_eq[0, :n] = 1.0
    for i in range(n):
        A_eq[i + 1, i] = 1.0
        A_eq[i + 1, n + i] = -1.0
        A_eq[i + 1, 2 * n + i] = 1.0
    b_eq = np.concatenate([[1.0], w_ref])

    res = minimize(
        obj_l1,
        z0,
        jac=grad_l1,
        method="SLSQP",
        bounds=bounds,
        constraints=[{"type": "eq", "fun": lambda z: A_eq @ z - b_eq, "jac": lambda z: A_eq}],
        options={"ftol": 1e-12, "maxiter": 500},
    )
    z_opt = np.asarray(res.x, dtype=np.float64)
    w = z_opt[:n]
    eq_resid = float(np.max(np.abs(A_eq @ z_opt - b_eq))) if np.all(np.isfinite(z_opt)) else np.inf
    feasible = (
        np.all(np.isfinite(z_opt))
        and eq_resid <= 1e-6
        and float(np.min(w)) >= lb - 1e-6
        and float(np.max(w)) <= ub + 1e-6
        and float(np.min(z_opt[n:])) >= -1e-6
    )
    if not res.success and not (res.status == 8 and feasible):
        raise RuntimeError(f"SLSQP failed in markowitz_turnover_weights (L1): {res.message}")
    if not feasible:
        raise RuntimeError(
            f"SLSQP returned infeasible weights in markowitz_turnover_weights (L1) "
            f"(eq_resid={eq_resid:.3e}, min={float(np.min(w)):.3e}, max={float(np.max(w)):.3e})."
        )
    return w


def evaluate_oos_portfolio(
    weights: np.ndarray,
    oos_returns: np.ndarray,
    true_cov: np.ndarray | None = None,
    annualization: int = 252,
) -> dict[str, float]:
    """Evaluate realized out-of-sample risk, return, and concentration metrics."""
    w = np.asarray(weights, dtype=np.float64)
    r = np.asarray(oos_returns, dtype=np.float64)
    port_ret = r @ w

    oos_var = float(np.var(port_ret, ddof=1))
    oos_vol = float(np.sqrt(oos_var * annualization))
    ann_ret = float(np.mean(port_ret) * annualization)
    sharpe = float(ann_ret / oos_vol) if oos_vol > 1e-12 else 0.0

    out = {
        "oos_daily_var": oos_var,
        "oos_ann_vol": oos_vol,
        "oos_ann_return": ann_ret,
        "oos_sharpe": sharpe,
        "gross_leverage": float(np.sum(np.abs(w))),
        "hhi_concentration": float(np.sum(w**2)),
    }
    if true_cov is not None:
        t_var = float(w @ true_cov @ w)
        out["true_daily_var"] = t_var
        out["true_ann_vol"] = float(np.sqrt(max(t_var, 0.0) * annualization))
    return out
