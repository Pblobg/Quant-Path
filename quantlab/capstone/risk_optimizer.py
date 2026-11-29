"""Random Matrix Theory Covariance Denoising & TC-Aware Convex Portfolio Optimizer.

Implements:
1. Marchenko-Pastur Constant-Residual Eigenvalue Clipping (Laloux et al. 1999,
   Bouchaud & Potters 2009) on rolling 252-day correlation matrices, rescaled
   by point-in-time asset EWMA volatilities -> Sigma_tilde_t.
2. Exact Euclidean projection onto the dollar-neutral, leverage-bounded,
   position-capped polytope:
       C = { w in R^N : 1^T w = 0, ||w||_1 <= 2.0, |w_i| <= 0.05 }.
3. ADMM convex solver maximizing:
       alpha_hat^T w - (gamma/2) w^T Sigma_tilde_t w
                     - lambda_tc ||w - w_{t-1}||_1
                     - (eta/2) ||w - w_{t-1}||_2^2
   subject to w in C.
4. Benchmarks: Naive Decile Long-Short & Raw Sample-Covariance Markowitz.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Tuple

import numpy as np


@dataclass(frozen=True)
class RMTDiagnostics:
    """Spectral and conditioning diagnostics for a single RMT covariance step."""

    q_ratio: float
    sigma_bulk_sq: float
    lambda_plus: float
    lambda_minus: float
    n_signal_modes: int
    raw_condition_number: float
    rmt_condition_number: float
    raw_eigenvalues: np.ndarray
    rmt_eigenvalues: np.ndarray


def compute_ewma_vol(
    returns_window: np.ndarray,
    halflife: float = 21.0,
) -> np.ndarray:
    """Compute strictly causal EWMA daily volatility per asset from trailing returns."""
    n_t, n_a = returns_window.shape
    decay = float(np.exp(-np.log(2.0) / halflife))
    ages = np.arange(n_t - 1, -1, -1, dtype=np.float64)
    w = decay ** ages
    w /= np.sum(w)
    mu = np.sum(w[:, None] * returns_window, axis=0)
    var = np.sum(w[:, None] * (returns_window - mu) ** 2, axis=0)
    return np.sqrt(np.maximum(var, 1e-8))


def rmt_denoise_covariance(
    returns_window: np.ndarray,
    ewma_halflife: float = 21.0,
) -> Tuple[np.ndarray, np.ndarray, RMTDiagnostics]:
    """Clean trailing covariance via Marchenko-Pastur Constant-Residual Clipping.

    Parameters
    ----------
    returns_window : np.ndarray, shape (T_w, N)
        Trailing return history (e.g., T_w=252, N=80) strictly up to date t.
    ewma_halflife : float
        Half-life in trading days for point-in-time asset volatility scaling.

    Returns
    -------
    cov_rmt : np.ndarray, shape (N, N)
        RMT-cleaned, strictly positive-definite covariance matrix Sigma_tilde_t.
    cov_sample : np.ndarray, shape (N, N)
        Raw sample covariance matrix on the same window (for benchmarking).
    diag : RMTDiagnostics
        Spectral diagnostics (q_ratio, lambda_plus, eigenvalues, condition numbers).
    """
    t_w, n_assets = returns_window.shape
    q = float(n_assets) / float(t_w)

    # Raw sample covariance
    cov_sample = np.cov(returns_window, rowvar=False, ddof=1)
    cov_sample = 0.5 * (cov_sample + cov_sample.T)

    # Sample correlation matrix
    std_s = np.sqrt(np.maximum(np.diag(cov_sample), 1e-12))
    corr_raw = cov_sample / np.outer(std_s, std_s)
    corr_raw = 0.5 * (corr_raw + corr_raw.T)
    np.fill_diagonal(corr_raw, 1.0)

    # Symmetric eigendecomposition (sorted descending)
    eigvals, eigvecs = np.linalg.eigh(corr_raw)
    order = np.argsort(eigvals)[::-1]
    eigvals = np.maximum(eigvals[order], 1e-10)
    eigvecs = eigvecs[:, order]

    # Iterative Laloux-Potters bulk variance estimation for Marchenko-Pastur edge
    # Start with sigma_bulk^2 = 1.0, refine once excluding strong market/sector modes
    mp_factor_plus = (1.0 + np.sqrt(q)) ** 2
    mp_factor_minus = (1.0 - np.sqrt(q)) ** 2

    sigma_bulk_sq = 1.0
    for _ in range(3):
        l_plus_iter = sigma_bulk_sq * mp_factor_plus
        bulk_mask = eigvals <= l_plus_iter
        if np.sum(bulk_mask) < 2:
            break
        # Effective noise variance = average variance of bulk eigenvalues
        sigma_bulk_sq = float(np.mean(eigvals[bulk_mask]))

    lambda_plus = sigma_bulk_sq * mp_factor_plus
    lambda_minus = sigma_bulk_sq * mp_factor_minus

    bulk_mask = eigvals <= lambda_plus
    n_signal = int(np.sum(~bulk_mask))
    # Guarantee at least 1 signal mode and at least 1 bulk mode
    if n_signal == 0:
        bulk_mask[0] = False
        n_signal = 1
    elif n_signal == n_assets:
        bulk_mask[-1] = True
        n_signal = n_assets - 1

    # Constant-Residual Eigenvalue Clipping: preserves trace(C) = N
    eigvals_clean = eigvals.copy()
    avg_bulk = float(np.mean(eigvals[bulk_mask]))
    eigvals_clean[bulk_mask] = max(avg_bulk, 1e-4)

    # Reconstruct correlation matrix and re-normalize diagonal to exact 1
    corr_clean = (eigvecs * eigvals_clean[None, :]) @ eigvecs.T
    corr_clean = 0.5 * (corr_clean + corr_clean.T)
    diag_norm = np.sqrt(np.maximum(np.diag(corr_clean), 1e-12))
    corr_clean = corr_clean / np.outer(diag_norm, diag_norm)
    corr_clean = 0.5 * (corr_clean + corr_clean.T)
    np.fill_diagonal(corr_clean, 1.0)

    # Rescale by point-in-time EWMA asset volatilities
    sigma_ewma = compute_ewma_vol(returns_window, halflife=ewma_halflife)
    cov_rmt = corr_clean * np.outer(sigma_ewma, sigma_ewma)
    cov_rmt = 0.5 * (cov_rmt + cov_rmt.T)

    # Ensure strict positive definiteness via tiny numerical jitter if needed
    eigs_rmt_cov = np.linalg.eigvalsh(cov_rmt)
    if eigs_rmt_cov[0] <= 1e-10:
        cov_rmt += (1e-8 - eigs_rmt_cov[0]) * np.eye(n_assets)
        eigs_rmt_cov = np.linalg.eigvalsh(cov_rmt)

    eigs_raw_cov = np.linalg.eigvalsh(cov_sample)
    raw_cond = float(eigs_raw_cov[-1] / max(float(eigs_raw_cov[0]), 1e-12))
    rmt_cond = float(eigs_rmt_cov[-1] / max(float(eigs_rmt_cov[0]), 1e-12))

    diag = RMTDiagnostics(
        q_ratio=q,
        sigma_bulk_sq=sigma_bulk_sq,
        lambda_plus=lambda_plus,
        lambda_minus=lambda_minus,
        n_signal_modes=n_signal,
        raw_condition_number=raw_cond,
        rmt_condition_number=rmt_cond,
        raw_eigenvalues=eigvals,
        rmt_eigenvalues=eigvals_clean,
    )
    return cov_rmt, cov_sample, diag


def _soft_threshold(x: np.ndarray, tau: float) -> np.ndarray:
    """Elementwise soft-thresholding operator S_tau(x)."""
    if tau <= 0.0:
        return x
    return np.sign(x) * np.maximum(np.abs(x) - tau, 0.0)


def _solve_mu_for_zero_sum(
    z: np.ndarray,
    tau: float,
    max_pos: float,
    tol: float = 1e-11,
) -> np.ndarray:
    """Find mu such that sum(clip(S_tau(z - mu), -max_pos, max_pos)) == 0.

    Uses safeguarded Newton-bisection on the piecewise-linear monotone function
    g(mu) = sum(v_i(mu)), converging to machine precision in ~4-6 iterations.
    """
    lo = float(np.min(z)) - tau - max_pos - 1e-6
    hi = float(np.max(z)) + tau + max_pos + 1e-6
    mu = float(np.mean(z))
    if not (lo < mu < hi):
        mu = 0.5 * (lo + hi)

    for _ in range(25):
        shifted = z - mu
        abs_s = np.abs(shifted)
        v = np.clip(np.sign(shifted) * np.maximum(abs_s - tau, 0.0), -max_pos, max_pos)
        g = float(np.sum(v))
        if abs(g) <= tol or (hi - lo) <= 1e-13:
            return v
        if g > 0.0:
            lo = mu
        else:
            hi = mu
        # Exact piecewise-linear derivative: -(count of strictly active coords)
        active = int(np.sum((abs_s > tau) & (abs_s < tau + max_pos)))
        if active > 0:
            mu_new = mu + g / float(active)
            if lo < mu_new < hi:
                mu = mu_new
                continue
        mu = 0.5 * (lo + hi)

    shifted = z - 0.5 * (lo + hi)
    return np.clip(np.sign(shifted) * np.maximum(np.abs(shifted) - tau, 0.0), -max_pos, max_pos)


def project_portfolio_constraints(
    z: np.ndarray,
    max_gross: float = 2.0,
    max_pos: float = 0.05,
    tol: float = 1e-8,
) -> np.ndarray:
    """Exact Euclidean projection onto {w: 1^T w = 0, ||w||_1 <= max_gross, |w_i| <= max_pos}.

    Uses exact KKT dual characterization:
        w_i(mu, tau) = clip(S_tau(z_i - mu), -max_pos, max_pos)
    solved via safeguarded Newton-bisection to high accuracy in microseconds.
    """
    v0 = _solve_mu_for_zero_sum(z, tau=0.0, max_pos=max_pos, tol=tol)
    gross0 = float(np.sum(np.abs(v0)))
    if gross0 <= max_gross + tol:
        return v0

    # Outer safeguarded Newton-bisection on L1 dual multiplier tau >= 0
    tau_lo = 0.0
    tau_hi = float(np.max(np.abs(z - np.median(z)))) + 1e-6
    tau = min(0.5 * tau_hi, (gross0 - max_gross) / max(float(len(z)), 1.0))
    inner_tol = max(tol, 1e-7)

    for _ in range(18):
        v = _solve_mu_for_zero_sum(z, tau=tau, max_pos=max_pos, tol=inner_tol)
        gross = float(np.sum(np.abs(v)))
        err = gross - max_gross
        if abs(err) <= tol or (tau_hi - tau_lo) <= tol * 0.1:
            return _solve_mu_for_zero_sum(z, tau=tau, max_pos=max_pos, tol=min(tol, 1e-10))
        if err > 0.0:
            tau_lo = tau
        else:
            tau_hi = tau
        n_interior = int(np.sum((np.abs(v) > 1e-10) & (np.abs(v) < max_pos - 1e-10)))
        if n_interior > 0:
            tau_new = tau + err / float(n_interior)
            if tau_lo < tau_new < tau_hi:
                tau = tau_new
                continue
        tau = 0.5 * (tau_lo + tau_hi)

    return _solve_mu_for_zero_sum(z, tau=tau_hi, max_pos=max_pos, tol=min(tol, 1e-10))


def solve_tc_aware_portfolio(
    alpha: np.ndarray,
    cov: np.ndarray,
    w_prev: np.ndarray,
    gamma: float = 12.0,
    lambda_tc: float = 0.0008,
    eta: float = 0.0035,
    max_gross: float = 2.0,
    max_pos: float = 0.05,
    max_iter: int = 28,
    tol: float = 1e-5,
) -> np.ndarray:
    """Solve TC-aware convex portfolio problem via 2-block ADMM.

    Maximizes:
        alpha^T w - (gamma/2) w^T cov w - lambda_tc ||w - w_prev||_1
                  - (eta/2) ||w - w_prev||_2^2
    subject to:
        1^T w = 0,  ||w||_1 <= max_gross,  |w_i| <= max_pos.
    """
    n = len(alpha)
    H = gamma * cov + eta * np.eye(n)
    c = alpha + eta * w_prev

    # Fast FISTA path when L1 transaction cost penalty is zero
    if lambda_tc <= 1e-15:
        lip = float(np.linalg.eigvalsh(H)[-1]) + 1e-8
        step = 1.0 / lip
        if float(np.dot(w_prev, w_prev)) > 1e-12:
            w = project_portfolio_constraints(w_prev, max_gross=max_gross, max_pos=max_pos, tol=1e-7)
        else:
            # Closed-form unconstrained Markowitz warm start
            try:
                w_unc = np.linalg.solve(H + 1e-6 * np.eye(n), c)
            except np.linalg.LinAlgError:
                w_unc = c / lip
            w = project_portfolio_constraints(w_unc, max_gross=max_gross, max_pos=max_pos, tol=1e-7)
        y_acc = w.copy()
        t_acc = 1.0
        for k in range(max_iter):
            grad = H @ y_acc - c
            w_new = project_portfolio_constraints(
                y_acc - step * grad, max_gross=max_gross, max_pos=max_pos, tol=1e-6
            )
            diff = w_new - w
            if k >= 3 and float(np.dot(diff, diff)) < (tol * tol * 4.0):
                return project_portfolio_constraints(w_new, max_gross=max_gross, max_pos=max_pos, tol=1e-11)
            t_next = 0.5 * (1.0 + np.sqrt(1.0 + 4.0 * t_acc * t_acc))
            y_acc = w_new + ((t_acc - 1.0) / t_next) * diff
            w = w_new
            t_acc = t_next
        return project_portfolio_constraints(w, max_gross=max_gross, max_pos=max_pos, tol=1e-11)

    # Choose well-conditioned ADMM penalty rho scaled to Hessian spectrum
    diag_scale = float(np.mean(np.diag(H)))
    rho = max(diag_scale * 2.5, 0.02)

    A = H + 2.0 * rho * np.eye(n)
    L = np.linalg.cholesky(A)

    w = w_prev.copy()
    u = np.zeros(n, dtype=np.float64)  # u = w - w_prev
    v = w_prev.copy()                  # v = w in constraint set C
    y_u = np.zeros(n, dtype=np.float64)
    y_v = np.zeros(n, dtype=np.float64)

    thresh = lambda_tc / rho

    for k in range(max_iter):
        # 1. w-update via pre-factored Cholesky solve
        rhs = c + rho * (w_prev + u - y_u) + rho * (v - y_v)
        tmp = np.linalg.solve(L, rhs)
        w = np.linalg.solve(L.T, tmp)

        # 2. u-update via L1 proximal (soft-thresholding)
        u_old = u
        v_old = v
        u = _soft_threshold(w - w_prev + y_u, thresh)

        # 3. v-update via exact projection onto C
        v = project_portfolio_constraints(w + y_v, max_gross=max_gross, max_pos=max_pos, tol=1e-6)

        # 4. Dual updates
        r_u = w - w_prev - u
        r_v = w - v
        y_u += r_u
        y_v += r_v

        if k >= 6 and (k % 3 == 0):
            prim_res = np.sqrt(float(np.dot(r_u, r_u) + np.dot(r_v, r_v)))
            du = u - u_old
            dv = v - v_old
            dual_res = rho * np.sqrt(float(np.dot(du, du) + np.dot(dv, dv)))
            if prim_res < tol and dual_res < tol:
                break

    # Final exact projection guarantees hard constraints hold to ~1e-11
    return project_portfolio_constraints(v, max_gross=max_gross, max_pos=max_pos, tol=1e-11)


def naive_decile_weights(
    alpha_scores: np.ndarray,
    decile_frac: float = 0.10,
    max_gross: float = 2.0,
) -> np.ndarray:
    """Naive Equal-Weighted Top/Bottom Decile Long-Short benchmark.

    Long top 10% stocks (+1.0 total), short bottom 10% stocks (-1.0 total).
    """
    n = len(alpha_scores)
    k = max(1, int(round(n * decile_frac)))
    order = np.argsort(alpha_scores)
    w = np.zeros(n, dtype=np.float64)
    side_weight = (0.5 * max_gross) / float(k)
    w[order[-k:]] = side_weight
    w[order[:k]] = -side_weight
    return w


def sample_markowitz_weights(
    alpha: np.ndarray,
    cov_sample: np.ndarray,
    gamma: float = 12.0,
    max_gross: float = 2.0,
    max_pos: float = 0.05,
    w_init: np.ndarray | None = None,
) -> np.ndarray:
    """Raw Sample-Covariance Markowitz benchmark (no RMT cleaning, no TC penalty)."""
    n = len(alpha)
    # Add microscopic jitter only to ensure invertibility if nearly singular
    cov_reg = cov_sample + 1e-9 * np.eye(n)
    return solve_tc_aware_portfolio(
        alpha=alpha,
        cov=cov_reg,
        w_prev=np.zeros(n, dtype=np.float64) if w_init is None else w_init,
        gamma=gamma,
        lambda_tc=0.0,
        eta=0.0,
        max_gross=max_gross,
        max_pos=max_pos,
        max_iter=20,
    )
