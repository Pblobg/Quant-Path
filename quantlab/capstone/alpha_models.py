"""Pure-NumPy Vectorized Cross-Sectional Alpha Models.

Implements four institutional cross-sectional return forecasting models without
external ML dependencies (pure NumPy/SciPy):
1. OLSAlphaModel: Unregularized pooled cross-sectional OLS baseline.
2. RidgeAlphaModel: Cross-sectional L2 Ridge via economy SVD with inner
   Purged K-Fold walk-forward regularization tuning.
3. ShallowGBDTAlphaModel: Pure-NumPy vectorized depth-2 quantile-split Gradient
   Boosted Regression Trees capturing non-linear regime interactions (e.g.
   short-term reversal amplified by liquidity shocks, vol-conditioned momentum).
4. ICWeightedEnsemble: Strictly causal rolling EWMA Rank-IC weighted ensemble
   combining Ridge + GBDT predictions (lagged by horizon h to guarantee zero
   label leakage).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
from scipy.stats import rankdata, spearmanr

from .purged_cv import PurgedKFold


def _zscore_rows(mat: np.ndarray) -> np.ndarray:
    """Standardize each date row cross-sectionally to mean=0, std=1."""
    mu = np.mean(mat, axis=1, keepdims=True)
    sd = np.std(mat, axis=1, keepdims=True)
    return np.where(sd > 1e-12, (mat - mu) / np.maximum(sd, 1e-12), 0.0)


def _mean_cross_sectional_ic(preds: np.ndarray, targets: np.ndarray) -> float:
    """Fast vectorized mean daily Spearman Rank IC across rows of shape (T, N).

    Uses exact average tie-breaking (`scipy.stats.rankdata`) and explicitly
    guards constant/zero-variance rows so all-zero predictions return 0.0.
    """
    valid_rows = np.all(np.isfinite(preds), axis=1) & np.all(np.isfinite(targets), axis=1)
    if not np.any(valid_rows):
        return 0.0
    P = preds[valid_rows]
    Y = targets[valid_rows]
    non_const = (np.ptp(P, axis=1) >= 1e-14) & (np.ptp(Y, axis=1) >= 1e-14)
    if not np.any(non_const):
        return 0.0
    P = P[non_const]
    Y = Y[non_const]
    rp = rankdata(P, method="average", axis=1).astype(np.float64)
    ry = rankdata(Y, method="average", axis=1).astype(np.float64)
    rp -= np.mean(rp, axis=1, keepdims=True)
    ry -= np.mean(ry, axis=1, keepdims=True)
    num = np.sum(rp * ry, axis=1)
    den = np.sqrt(np.sum(rp * rp, axis=1) * np.sum(ry * ry, axis=1))
    good = den > 1e-12
    if not np.any(good):
        return 0.0
    return float(np.mean(num[good] / den[good]))


def _flatten_valid(
    X: np.ndarray,
    y: np.ndarray,
) -> Tuple[np.ndarray, np.ndarray]:
    """Flatten (T, N, K) and (T, N) keeping strictly finite target rows."""
    n_t, n_a, n_k = X.shape
    X2 = X.reshape(n_t * n_a, n_k)
    y2 = y.reshape(n_t * n_a)
    mask = np.isfinite(y2) & np.all(np.isfinite(X2), axis=1)
    return X2[mask], y2[mask]


class OLSAlphaModel:
    """Unregularized Cross-Sectional OLS Baseline."""

    def __init__(self) -> None:
        self.coef_: Optional[np.ndarray] = None
        self.intercept_: float = 0.0

    def fit(
        self,
        X_train: np.ndarray,
        y_train: np.ndarray,
        train_dates: Optional[np.ndarray] = None,
    ) -> "OLSAlphaModel":
        X2, y2 = _flatten_valid(X_train, y_train)
        x_mean = np.mean(X2, axis=0)
        y_mean = float(np.mean(y2))
        Xc = X2 - x_mean
        yc = y2 - y_mean
        # Economy SVD least squares (minimum-norm OLS)
        coef, *_ = np.linalg.lstsq(Xc, yc, rcond=None)
        self.coef_ = coef
        self.intercept_ = y_mean - float(np.dot(x_mean, coef))
        return self

    def predict(self, X_test: np.ndarray) -> np.ndarray:
        assert self.coef_ is not None, "Model must be fitted before predict."
        raw = np.tensordot(X_test, self.coef_, axes=([-1], [0])) + self.intercept_
        return _zscore_rows(raw)


class RidgeAlphaModel:
    """Cross-Sectional L2 Ridge via SVD with Purged K-Fold Lambda Tuning."""

    def __init__(
        self,
        alphas: Sequence[float] = (
            100.0,
            500.0,
            2000.0,
            10000.0,
            20000.0,
            50000.0,
            150000.0,
            500000.0,
            2000000.0,
        ),
        horizon: int = 5,
        embargo_days: int = 5,
        n_inner_splits: int = 3,
        tuning_metric: str = "mse",
    ) -> None:
        if tuning_metric not in ("mse", "ic"):
            raise ValueError(f"Unsupported tuning_metric {tuning_metric!r}; expected 'mse' or 'ic'.")
        self.alphas = tuple(float(a) for a in alphas)
        self.horizon = horizon
        self.embargo_days = embargo_days
        self.n_inner_splits = n_inner_splits
        self.tuning_metric = tuning_metric
        self.best_alpha_: float = self.alphas[len(self.alphas) // 2]
        self.coef_: Optional[np.ndarray] = None
        self.intercept_: float = 0.0

    @staticmethod
    def _svd_ridge_coefs(
        Xc: np.ndarray,
        yc: np.ndarray,
        alphas: Sequence[float],
    ) -> List[np.ndarray]:
        """Compute exact SVD/spectral Ridge coefficients for all alphas in one pass."""
        # Thin QR -> R is KxK, SVD(R) yields exact singular values s and right vectors Vt of Xc
        _, R = np.linalg.qr(Xc, mode="reduced")
        _, s, Vt = np.linalg.svd(R, full_matrices=False)
        xty = Xc.T @ yc
        v_xty = Vt @ xty
        s2 = s ** 2
        return [Vt.T @ (v_xty / (s2 + alpha)) for alpha in alphas]

    def fit(
        self,
        X_train: np.ndarray,
        y_train: np.ndarray,
        train_dates: Optional[np.ndarray] = None,
    ) -> "RidgeAlphaModel":
        n_t = X_train.shape[0]
        if train_dates is None:
            train_dates = np.arange(n_t, dtype=np.int64)

        # Inner Purged K-Fold CV to select L2 penalty without lookahead
        if n_t >= 60:
            pkf = PurgedKFold(
                n_splits=self.n_inner_splits,
                horizon=self.horizon,
                embargo_days=self.embargo_days,
            )
            scores = np.zeros(len(self.alphas), dtype=np.float64)
            counts = np.zeros(len(self.alphas), dtype=np.float64)

            for tr_pos, val_pos in pkf.split(train_dates):
                X_tr_f, y_tr_f = _flatten_valid(X_train[tr_pos], y_train[tr_pos])
                if len(y_tr_f) < 50:
                    continue
                x_mu = np.mean(X_tr_f, axis=0)
                y_mu = float(np.mean(y_tr_f))
                coefs = self._svd_ridge_coefs(X_tr_f - x_mu, y_tr_f - y_mu, self.alphas)

                X_val = X_train[val_pos]
                y_val = y_train[val_pos]
                if self.tuning_metric == "mse":
                    X_va_f, y_va_f = _flatten_valid(X_val, y_val)
                    if len(y_va_f) == 0:
                        continue
                    X_va_c = X_va_f - x_mu
                    for idx, c in enumerate(coefs):
                        err = y_va_f - (X_va_c @ c + y_mu)
                        scores[idx] -= float(np.mean(err * err))
                        counts[idx] += 1.0
                else:
                    for idx, c in enumerate(coefs):
                        pred_val = np.tensordot(X_val - x_mu, c, axes=([-1], [0])) + y_mu
                        scores[idx] += _mean_cross_sectional_ic(pred_val, y_val)
                        counts[idx] += 1.0

            valid_mask = counts > 0
            if np.any(valid_mask):
                avg_scores = np.where(valid_mask, scores / np.maximum(counts, 1.0), -1e9)
                self.best_alpha_ = self.alphas[int(np.argmax(avg_scores))]

        # Final SVD fit on full purged training window
        X2, y2 = _flatten_valid(X_train, y_train)
        x_mean = np.mean(X2, axis=0)
        y_mean = float(np.mean(y2))
        self.coef_ = self._svd_ridge_coefs(X2 - x_mean, y2 - y_mean, [self.best_alpha_])[0]
        self.intercept_ = y_mean - float(np.dot(x_mean, self.coef_))
        return self

    def predict(self, X_test: np.ndarray) -> np.ndarray:
        assert self.coef_ is not None, "Model must be fitted before predict."
        raw = np.tensordot(X_test, self.coef_, axes=([-1], [0])) + self.intercept_
        return _zscore_rows(raw)


@dataclass(frozen=True)
class Depth2Tree:
    """Compact representation of a depth-2 regression tree."""

    f0: int
    thr0: float
    f_l: int
    thr_l: float
    f_r: int
    thr_r: float
    v_ll: float
    v_lr: float
    v_rl: float
    v_rr: float


class ShallowGBDTAlphaModel:
    """Pure-NumPy Vectorized Depth-2 Quantile-Split GBDT.

    Depth-2 trees explicitly model pairwise feature interactions (e.g., short-term
    reversal x liquidity shock, momentum x volatility regime) while staying
    strongly regularized against low-SNR financial overfitting.
    """

    def __init__(
        self,
        n_estimators: int = 55,
        learning_rate: float = 0.06,
        n_bins: int = 12,
        l2_reg: float = 120.0,
        min_leaf_samples: int = 120,
        subsample: float = 0.80,
        seed: int = 42,
    ) -> None:
        self.n_estimators = n_estimators
        self.learning_rate = learning_rate
        self.n_bins = n_bins
        self.l2_reg = l2_reg
        self.min_leaf_samples = min_leaf_samples
        self.subsample = subsample
        self.seed = seed

        self.trees_: List[Depth2Tree] = []
        self.base_score_: float = 0.0
        self.feature_importances_: Optional[np.ndarray] = None
        self.interaction_gains_: Dict[Tuple[int, int], float] = {}

    def _find_best_split(
        self,
        bins_node: np.ndarray,
        grad_node: np.ndarray,
        bin_edges: List[np.ndarray],
    ) -> Tuple[int, int, float, float]:
        """Find best (feature_idx, bin_idx, threshold_val, gain) via histogram cumsum."""
        n_samples, n_feat = bins_node.shape
        total_g = float(np.sum(grad_node))
        base_score = (total_g * total_g) / (float(n_samples) + self.l2_reg)

        best_gain = 0.0
        best_feat = -1
        best_bin = -1
        best_thr = 0.0

        min_leaf = self.min_leaf_samples
        lam = self.l2_reg

        for k in range(n_feat):
            edges = bin_edges[k]
            n_b = len(edges) + 1
            if n_b < 2:
                continue
            b_col = bins_node[:, k]
            cnt = np.bincount(b_col, minlength=n_b)
            gsum = np.bincount(b_col, weights=grad_node, minlength=n_b)

            cnt_l = np.cumsum(cnt)[:-1]
            cnt_r = n_samples - cnt_l
            valid = (cnt_l >= min_leaf) & (cnt_r >= min_leaf)
            if not np.any(valid):
                continue

            g_l = np.cumsum(gsum)[:-1]
            g_r = total_g - g_l
            gains = (g_l * g_l) / (cnt_l + lam) + (g_r * g_r) / (cnt_r + lam) - base_score
            gains = np.where(valid, gains, -1.0)

            idx_max = int(np.argmax(gains))
            g_max = float(gains[idx_max])
            if g_max > best_gain:
                best_gain = g_max
                best_feat = k
                best_bin = idx_max
                best_thr = float(edges[idx_max])

        return best_feat, best_bin, best_thr, best_gain

    def _leaf_value(self, grad_leaf: np.ndarray) -> float:
        n = len(grad_leaf)
        if n == 0:
            return 0.0
        return float(np.sum(grad_leaf)) / (float(n) + self.l2_reg)

    def fit(
        self,
        X_train: np.ndarray,
        y_train: np.ndarray,
        train_dates: Optional[np.ndarray] = None,
    ) -> "ShallowGBDTAlphaModel":
        X2, y2 = _flatten_valid(X_train, y_train)
        n_samples, n_feat = X2.shape
        rng = np.random.default_rng(self.seed)

        # Standardize target scale for stable L2 leaf regularization across folds
        y_std = float(np.std(y2))
        y_mean = float(np.mean(y2))
        y_scaled = (y2 - y_mean) / max(y_std, 1e-8)

        # Compute quantile bin edges strictly on training data
        qs = np.linspace(0.0, 1.0, self.n_bins + 1)[1:-1]
        bin_edges: List[np.ndarray] = []
        bins = np.empty((n_samples, n_feat), dtype=np.int32)
        for k in range(n_feat):
            edges = np.unique(np.quantile(X2[:, k], qs))
            bin_edges.append(edges)
            # side="left" enforces exact equivalence: bin <= b_idx  <==>  x <= edges[b_idx]
            bins[:, k] = np.searchsorted(edges, X2[:, k], side="left")

        self.base_score_ = 0.0
        pred = np.zeros(n_samples, dtype=np.float64)
        self.trees_ = []
        importances = np.zeros(n_feat, dtype=np.float64)
        inter_gains: Dict[Tuple[int, int], float] = {}

        sub_n = max(int(self.subsample * n_samples), 2 * self.min_leaf_samples)

        for _ in range(self.n_estimators):
            grad = y_scaled - pred

            if self.subsample < 1.0 and sub_n < n_samples:
                sub_idx = rng.choice(n_samples, size=sub_n, replace=False)
                b_sub = bins[sub_idx]
                g_sub = grad[sub_idx]
            else:
                b_sub = bins
                g_sub = grad

            # Root split
            f0, b0, thr0, gain0 = self._find_best_split(b_sub, g_sub, bin_edges)
            if f0 < 0 or gain0 <= 1e-10:
                break
            importances[f0] += gain0

            left_mask = b_sub[:, f0] <= b0
            right_mask = ~left_mask

            # Left child split
            f_l, b_l, thr_l, gain_l = self._find_best_split(
                b_sub[left_mask], g_sub[left_mask], bin_edges
            )
            if f_l >= 0 and gain_l > 1e-10:
                importances[f_l] += gain_l
                pair = (min(f0, f_l), max(f0, f_l))
                inter_gains[pair] = inter_gains.get(pair, 0.0) + gain_l
                ll_m = b_sub[left_mask, f_l] <= b_l
                v_ll = self._leaf_value(g_sub[left_mask][ll_m])
                v_lr = self._leaf_value(g_sub[left_mask][~ll_m])
            else:
                f_l, thr_l = f0, thr0
                v_leaf = self._leaf_value(g_sub[left_mask])
                v_ll, v_lr = v_leaf, v_leaf

            # Right child split
            f_r, b_r, thr_r, gain_r = self._find_best_split(
                b_sub[right_mask], g_sub[right_mask], bin_edges
            )
            if f_r >= 0 and gain_r > 1e-10:
                importances[f_r] += gain_r
                pair = (min(f0, f_r), max(f0, f_r))
                inter_gains[pair] = inter_gains.get(pair, 0.0) + gain_r
                rl_m = b_sub[right_mask, f_r] <= b_r
                v_rl = self._leaf_value(g_sub[right_mask][rl_m])
                v_rr = self._leaf_value(g_sub[right_mask][~rl_m])
            else:
                f_r, thr_r = f0, thr0
                v_leaf = self._leaf_value(g_sub[right_mask])
                v_rl, v_rr = v_leaf, v_leaf

            tree = Depth2Tree(
                f0=f0, thr0=thr0,
                f_l=f_l, thr_l=thr_l,
                f_r=f_r, thr_r=thr_r,
                v_ll=v_ll, v_lr=v_lr,
                v_rl=v_rl, v_rr=v_rr,
            )
            self.trees_.append(tree)

            # Update training predictions vectorized
            go_l = X2[:, f0] <= thr0
            tree_pred = np.where(
                go_l,
                np.where(X2[:, f_l] <= thr_l, v_ll, v_lr),
                np.where(X2[:, f_r] <= thr_r, v_rl, v_rr),
            )
            pred += self.learning_rate * tree_pred

        tot_imp = float(np.sum(importances))
        self.feature_importances_ = (
            importances / tot_imp if tot_imp > 1e-12 else np.full(n_feat, 1.0 / n_feat)
        )
        self.interaction_gains_ = inter_gains
        return self

    def predict(self, X_test: np.ndarray) -> np.ndarray:
        n_t, n_a, n_k = X_test.shape
        X2 = X_test.reshape(n_t * n_a, n_k)
        out = np.full(n_t * n_a, self.base_score_, dtype=np.float64)

        lr = self.learning_rate
        for tr in self.trees_:
            go_l = X2[:, tr.f0] <= tr.thr0
            out += lr * np.where(
                go_l,
                np.where(X2[:, tr.f_l] <= tr.thr_l, tr.v_ll, tr.v_lr),
                np.where(X2[:, tr.f_r] <= tr.thr_r, tr.v_rl, tr.v_rr),
            )

        return _zscore_rows(out.reshape(n_t, n_a))


class ICWeightedEnsemble:
    """Strictly Causal Rolling EWMA Rank-IC Weighted Ensemble (Ridge + GBDT).

    At OOS decision date t, computes trailing EWMA realized Rank IC for each
    component model using ONLY dates tau <= t - horizon (whose h-day forward
    returns have completely settled by date t). Combines cross-sectionally
    standardized predictions with non-negative normalized weights.
    """

    def __init__(
        self,
        horizon: int = 5,
        ewma_halflife: float = 63.0,
        prior_strength: float = 15.0,
        min_weight: float = 0.20,
    ) -> None:
        self.horizon = horizon
        self.ewma_halflife = ewma_halflife
        self.prior_strength = prior_strength
        self.min_weight = min_weight
        self.weight_history_: Optional[np.ndarray] = None

    def combine(
        self,
        preds_ridge: np.ndarray,
        preds_gbdt: np.ndarray,
        fwd_returns: np.ndarray,
        oos_indices: np.ndarray,
    ) -> np.ndarray:
        """Produce strictly causal combined alpha predictions over `oos_indices`."""
        n_oos = len(oos_indices)
        n_assets = preds_ridge.shape[1]
        combined = np.zeros((n_oos, n_assets), dtype=np.float64)
        weights = np.full((n_oos, 2), 0.5, dtype=np.float64)

        # Precompute realized daily Rank IC for each OOS date (only accessed with lag >= horizon)
        ic_r = np.zeros(n_oos, dtype=np.float64)
        ic_g = np.zeros(n_oos, dtype=np.float64)
        valid_ic = np.zeros(n_oos, dtype=bool)

        for idx, t in enumerate(oos_indices):
            y_t = fwd_returns[t]
            if not np.all(np.isfinite(y_t)):
                continue
            pr = preds_ridge[idx]
            pg = preds_gbdt[idx]
            if np.std(pr) > 1e-12 and np.std(pg) > 1e-12 and np.std(y_t) > 1e-12:
                rr = float(spearmanr(pr, y_t).statistic)
                rg = float(spearmanr(pg, y_t).statistic)
                if np.isfinite(rr) and np.isfinite(rg):
                    ic_r[idx] = rr
                    ic_g[idx] = rg
                    valid_ic[idx] = True

        decay = float(np.exp(-np.log(2.0) / self.ewma_halflife))
        ewma_r = 0.0
        ewma_g = 0.0
        ewma_w = 0.0

        for idx in range(n_oos):
            # Incorporate newly settled label from (idx - horizon)
            settled = idx - self.horizon
            if settled >= 0 and valid_ic[settled]:
                ewma_r = decay * ewma_r + ic_r[settled]
                ewma_g = decay * ewma_g + ic_g[settled]
                ewma_w = decay * ewma_w + 1.0

            if ewma_w > 1e-9:
                # Shrink slightly toward equal prior early in OOS
                mean_r = max(ewma_r / ewma_w, 0.0)
                mean_g = max(ewma_g / ewma_w, 0.0)
                blend = ewma_w / (ewma_w + self.prior_strength)
                tot = mean_r + mean_g
                if tot > 1e-12:
                    raw_wr = blend * (mean_r / tot) + (1.0 - blend) * 0.5
                else:
                    raw_wr = 0.5
                w_r = float(np.clip(raw_wr, self.min_weight, 1.0 - self.min_weight))
                w_g = 1.0 - w_r
            else:
                w_r, w_g = 0.5, 0.5

            weights[idx] = (w_r, w_g)
            # Standardize each prediction cross-sectionally before blending
            pr_z = preds_ridge[idx]
            pg_z = preds_gbdt[idx]
            pr_z = (pr_z - np.mean(pr_z)) / max(float(np.std(pr_z)), 1e-12)
            pg_z = (pg_z - np.mean(pg_z)) / max(float(np.std(pg_z)), 1e-12)
            mix = w_r * pr_z + w_g * pg_z
            combined[idx] = (mix - np.mean(mix)) / max(float(np.std(mix)), 1e-12)

        self.weight_history_ = weights
        return combined
