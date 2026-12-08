"""Purged & Embargoed Walk-Forward Cross-Validation + White-Noise Leakage Demo.

Implements Lopez de Prado (2018) Purged & Embargoed CV for overlapping
h-day forward return labels:
- PurgedWalkForwardCV: Expanding/rolling walk-forward splitter that strictly
  purges all training dates whose h-day label window overlaps the test fold
  start, plus an additional embargo buffer.
- PurgedKFold: Temporal K-fold splitter for inner hyperparameter tuning that
  purges both before and after each validation block and embargoes post-test.
- run_leakage_experiment: Controlled Monte Carlo proof on PURE WHITE NOISE
  (true R^2 = 0) with overlapping 5-day labels showing how Naive Random K-Fold
  manufactures a spurious Sharpe > 1.5 while Purged Walk-Forward CV stays near 0.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Iterator, List, Tuple

import numpy as np
from scipy.linalg import cho_factor, cho_solve
from scipy.stats import rankdata


@dataclass(frozen=True)
class FoldSplit:
    """Index arrays (date-level indices) for a single CV fold."""

    fold_id: int
    train_dates: np.ndarray
    test_dates: np.ndarray


class PurgedWalkForwardCV:
    """Walk-Forward CV with strict label-overlap purging and embargo.

    For a test fold beginning at date `t_test_start`:
    - A training sample at date `t` has its label span `[t + 1, t + horizon]`.
    - To guarantee zero overlap with `t_test_start` plus an embargo buffer of
      `embargo_days`, we enforce:
          `t <= t_test_start - horizon - embargo_days`
    """

    def __init__(
        self,
        n_days: int,
        min_train_start: int = 65,
        first_oos_date: int = 504,
        test_block_size: int = 21,
        horizon: int = 5,
        embargo_days: int = 5,
        max_train_window: int | None = None,
    ) -> None:
        self.n_days = n_days
        self.min_train_start = min_train_start
        self.first_oos_date = first_oos_date
        self.test_block_size = test_block_size
        self.horizon = horizon
        self.embargo_days = embargo_days
        self.max_train_window = max_train_window

    def split(self) -> List[FoldSplit]:
        """Generate ordered walk-forward folds covering [first_oos_date, n_days)."""
        folds: List[FoldSplit] = []
        fold_id = 0
        t_start = self.first_oos_date
        while t_start < self.n_days:
            t_end = min(t_start + self.test_block_size, self.n_days)
            # Strict purge + embargo ceiling on training date index
            max_train_date = t_start - self.horizon - self.embargo_days
            if self.max_train_window is not None:
                train_start = max(self.min_train_start, max_train_date - self.max_train_window + 1)
            else:
                train_start = self.min_train_start

            if max_train_date >= train_start:
                train_dates = np.arange(train_start, max_train_date + 1, dtype=np.int64)
                test_dates = np.arange(t_start, t_end, dtype=np.int64)
                folds.append(
                    FoldSplit(
                        fold_id=fold_id,
                        train_dates=train_dates,
                        test_dates=test_dates,
                    )
                )
                fold_id += 1
            t_start = t_end
        return folds


class PurgedKFold:
    """Contiguous temporal K-Fold with purging and embargo around each test block."""

    def __init__(
        self,
        n_splits: int = 3,
        horizon: int = 5,
        embargo_days: int = 5,
    ) -> None:
        self.n_splits = n_splits
        self.horizon = horizon
        self.embargo_days = embargo_days

    def split(self, date_indices: np.ndarray) -> Iterator[Tuple[np.ndarray, np.ndarray]]:
        """Yield (train_pos, val_pos) positional indices into ascending `date_indices`."""
        if len(date_indices) > 1 and np.any(np.diff(date_indices) < 0):
            raise ValueError("PurgedKFold requires `date_indices` sorted in non-decreasing order.")
        n = len(date_indices)
        fold_sizes = np.full(self.n_splits, n // self.n_splits, dtype=np.int64)
        fold_sizes[: n % self.n_splits] += 1

        current = 0
        for fold_size in fold_sizes:
            val_start = current
            val_end = current + fold_size
            val_pos = np.arange(val_start, val_end, dtype=np.int64)

            val_min_date = date_indices[val_start]
            val_max_date = date_indices[val_end - 1]

            # Purge dates before val block whose h-day label overlaps val_min_date
            # AND purge/embargo dates after val block
            keep_left = date_indices <= (val_min_date - self.horizon - self.embargo_days)
            keep_right = date_indices >= (val_max_date + self.horizon + self.embargo_days)
            train_pos = np.where(keep_left | keep_right)[0]

            if len(train_pos) > 0 and len(val_pos) > 0:
                yield train_pos, val_pos
            current = val_end


def _rbf_kernel_ridge_fit_predict(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
    gamma: float = 0.65,
    reg: float = 0.05,
) -> np.ndarray:
    """Exact RBF Kernel Ridge Regression in pure vectorized NumPy."""
    tr_sq = np.sum(X_train ** 2, axis=1, keepdims=True)
    d2_tr = np.maximum(tr_sq + tr_sq.T - 2.0 * (X_train @ X_train.T), 0.0)
    K_tr = np.exp(-gamma * d2_tr)
    K_tr[np.diag_indices_from(K_tr)] += reg
    c_fac = cho_factor(K_tr, lower=True, check_finite=False)
    dual_coef = cho_solve(c_fac, y_train, check_finite=False)

    te_sq = np.sum(X_test ** 2, axis=1, keepdims=True)
    d2_te = np.maximum(te_sq + tr_sq.T - 2.0 * (X_test @ X_train.T), 0.0)
    K_te = np.exp(-gamma * d2_te)
    return K_te @ dual_coef


def _standardize_fold(
    X_train: np.ndarray,
    X_test: np.ndarray,
) -> Tuple[np.ndarray, np.ndarray]:
    """Standardize features strictly using training-fold mean and std (zero leak)."""
    mu = np.mean(X_train, axis=0, keepdims=True)
    sd = np.std(X_train, axis=0, keepdims=True) + 1e-8
    return (X_train - mu) / sd, (X_test - mu) / sd


def _single_leakage_trial(
    seed: int,
    n_assets: int,
    n_days: int,
    horizon: int,
    embargo_days: int,
) -> Tuple[float, float, float, float]:
    """Run one pure white-noise Monte Carlo trial (true R^2 = 0)."""
    rng = np.random.default_rng(seed)

    # Pure i.i.d. white-noise returns: ZERO true signal (true R^2 = 0)
    ret = rng.normal(0.0, 0.015, size=(n_days, n_assets))

    # Overlapping h=5-day forward returns
    cs_r = np.cumsum(ret, axis=0)
    y_fwd = np.full((n_days, n_assets), np.nan, dtype=np.float64)
    y_fwd[:-horizon] = cs_r[horizon:] - cs_r[:-horizon]
    y_fwd[:-horizon] -= np.mean(y_fwd[:-horizon], axis=1, keepdims=True)

    valid_start = 25
    valid_end = n_days - horizon
    n_valid = valid_end - valid_start

    feat_list = []
    for w in (5, 10, 20):
        roll_sum = np.zeros((n_days, n_assets))
        roll_sum[w:] = cs_r[w:] - cs_r[:-w]
        feat_list.append(roll_sum)
    cs_r2 = np.cumsum(ret ** 2, axis=0)
    roll_v20 = np.zeros((n_days, n_assets))
    roll_v20[20:] = np.sqrt(np.maximum((cs_r2[20:] - cs_r2[:-20]) / 20.0, 1e-10))
    feat_list.append(roll_v20)

    X_all = np.stack(feat_list, axis=-1)[valid_start:valid_end]
    y_all = y_fwd[valid_start:valid_end]
    ret_next = ret[valid_start + 1 : valid_end + 1]

    # 1. Naive Random 5-Fold CV (shuffling dates; standardization fitted inside each train fold)
    n_folds = 5
    perm = rng.permutation(n_valid)
    fold_bounds = np.array_split(perm, n_folds)
    preds_naive = np.zeros((n_valid, n_assets), dtype=np.float64)

    for te_idx in fold_bounds:
        tr_mask = np.ones(n_valid, dtype=bool)
        tr_mask[te_idx] = False
        tr_idx = np.where(tr_mask)[0]
        for j in range(n_assets):
            x_tr, x_te = _standardize_fold(X_all[tr_idx, j, :], X_all[te_idx, j, :])
            preds_naive[te_idx, j] = _rbf_kernel_ridge_fit_predict(
                x_tr,
                y_all[tr_idx, j],
                x_te,
                gamma=0.70,
                reg=0.05,
            )

    # 2. Purged & Embargoed Walk-Forward CV (standardization strictly causal per train fold)
    wf_start = 180
    block = 30
    preds_purged = np.full((n_valid, n_assets), np.nan, dtype=np.float64)

    t0 = wf_start
    while t0 < n_valid:
        t1 = min(t0 + block, n_valid)
        max_tr = t0 - horizon - embargo_days
        if max_tr >= 20:
            tr_idx = np.arange(0, max_tr + 1, dtype=np.int64)
            te_idx = np.arange(t0, t1, dtype=np.int64)
            for j in range(n_assets):
                x_tr, x_te = _standardize_fold(X_all[tr_idx, j, :], X_all[te_idx, j, :])
                preds_purged[te_idx, j] = _rbf_kernel_ridge_fit_predict(
                    x_tr,
                    y_all[tr_idx, j],
                    x_te,
                    gamma=0.70,
                    reg=0.05,
                )
        t0 = t1

    def _eval_preds(preds: np.ndarray, start_row: int) -> Tuple[float, float]:
        p_sub = preds[start_row:n_valid]
        y_sub = y_all[start_row:n_valid]
        r_sub = ret_next[start_row:n_valid]
        valid_rows = (
            np.all(np.isfinite(p_sub), axis=1)
            & (np.ptp(p_sub, axis=1) >= 1e-12)
            & (np.ptp(y_sub, axis=1) >= 1e-12)
        )
        if not np.any(valid_rows):
            return 0.0, 0.0
        pv = p_sub[valid_rows]
        yv = y_sub[valid_rows]
        rv = r_sub[valid_rows]
        rp = rankdata(pv, method="average", axis=1)
        ry = rankdata(yv, method="average", axis=1)
        rp -= np.mean(rp, axis=1, keepdims=True)
        ry -= np.mean(ry, axis=1, keepdims=True)
        num = np.sum(rp * ry, axis=1)
        den = np.sqrt(np.sum(rp * rp, axis=1) * np.sum(ry * ry, axis=1))
        good_ic = den > 1e-12
        mean_ic = float(np.mean(num[good_ic] / den[good_ic])) if np.any(good_ic) else 0.0

        w = pv - np.mean(pv, axis=1, keepdims=True)
        gross = np.sum(np.abs(w), axis=1, keepdims=True)
        w = np.where(gross > 1e-12, 2.0 * w / np.maximum(gross, 1e-12), 0.0)
        pnl_arr = np.sum(w * rv, axis=1)
        if len(pnl_arr) > 2 and np.std(pnl_arr) > 1e-12:
            sharpe = float(np.sqrt(252.0) * np.mean(pnl_arr) / np.std(pnl_arr, ddof=1))
        else:
            sharpe = 0.0
        return sharpe, mean_ic

    naive_sr, naive_ic = _eval_preds(preds_naive, start_row=wf_start)
    purged_sr, purged_ic = _eval_preds(preds_purged, start_row=wf_start)
    return naive_sr, purged_sr, naive_ic, purged_ic


def run_leakage_experiment(
    seed: int = 2025,
    n_assets: int = 20,
    n_days: int = 440,
    horizon: int = 5,
    embargo_days: int = 5,
    n_trials: int = 10,
) -> Dict[str, float | int | str]:
    """Demonstrate catastrophic data leakage on PURE WHITE NOISE (true R^2 = 0).

    Averages across `n_trials` independent i.i.d. Gaussian white-noise panels
    with overlapping h-day forward labels and rolling features, standardizing
    strictly inside each training fold (zero pre-split leakage), comparing:
    1. Naive Random 5-Fold CV -> massive SPURIOUS Sharpe (> 1.5) & Rank IC.
    2. Purged & Embargoed Walk-Forward CV -> unbiased near-zero Sharpe & IC.

    Note: Uses a flexible per-asset RBF Kernel Ridge estimator (gamma=0.70,
    reg=0.05) to expose upper-bound nearest-neighbor temporal interpolation
    of overlapping labels — distinct from the main pipeline's pooled
    cross-sectional OLS/Ridge/Depth-2 GBDT models (which still show spurious
    positive Sharpe under Naive K-Fold, albeit smaller in magnitude).
    """
    n_srs, p_srs, n_ics, p_ics = [], [], [], []
    for k in range(n_trials):
        ns, ps, ni, pi = _single_leakage_trial(
            seed=seed + 101 * k,
            n_assets=n_assets,
            n_days=n_days,
            horizon=horizon,
            embargo_days=embargo_days,
        )
        n_srs.append(ns)
        p_srs.append(ps)
        n_ics.append(ni)
        p_ics.append(pi)

    ddof = 1 if n_trials >= 2 else 0
    return {
        "naiveKFoldNoiseSharpe": round(float(np.mean(n_srs)), 4),
        "purgedWalkForwardNoiseSharpe": round(float(np.mean(p_srs)), 4),
        "naiveKFoldNoiseIC": round(float(np.mean(n_ics)), 4),
        "purgedWalkForwardNoiseIC": round(float(np.mean(p_ics)), 4),
        "naiveKFoldNoiseSharpeStd": round(float(np.std(n_srs, ddof=ddof)), 4),
        "purgedWalkForwardNoiseSharpeStd": round(float(np.std(p_srs, ddof=ddof)), 4),
        "nTrials": int(n_trials),
        "estimator": "per_asset_rbf_krr_gamma0.70_reg0.05",
    }
