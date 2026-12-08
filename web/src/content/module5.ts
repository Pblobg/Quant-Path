import type { CourseModule } from '../types/course';

export const module5: CourseModule = {
  id: 'module-5',
  number: 5,
  shortTitle: 'Financial ML & CV',
  title: 'Machine Learning in Low-SNR Financial Markets',
  subtitle:
    'Why R^2 = 0.002 is massive in equities, non-stationarity & cross-sectional normalization, Purged & Embargoed Walk-Forward CV, regularization vs. GBDTs, and the Deflated Sharpe Ratio.',
  estimatedHours: 6,
  measureTag: 'P-Measure (Alpha)',
  simulatorId: 'ml-purged-cv',
  simulatorBrief: String.raw`Run an interactive experiment comparing shuffled 5-fold K-Fold CV against **bidirectional 5-fold Purged & Embargoed K-Fold CV** (contiguous test blocks with pre-/post-test overlap purging and post-test embargo) using L2 Ridge regression on overlapping $h$-day return targets ($T = 480$ bars, persistent AR(1) features)—including a pure $R^2 = 0$ zero-alpha noise control! Adjust label overlap horizon $h$, true signal $R^2$, embargo gap $e$, Ridge penalty $\lambda$, feature count $p$, and random seed to compare cumulative equity curves and fold-by-fold Pearson IC.`,
  physicsBridge: {
    physicsConcept: 'Weak Signal Extraction in Non-Stationary Detector Noise & Look-Elsewhere Effect',
    physicsEquationLatex: String.raw`\text{SNR}_{\text{combined}} = \sqrt{N_{\text{indep}}}\,\text{SNR}_1, \qquad p_{\text{global}} = 1 - (1 - p_{\text{local}})^{M_{\text{trials}}}`,
    quantConcept: 'Low-R^2 Cross-Sectional Alpha, Purged Walk-Forward CV & Deflated Sharpe Ratio',
    quantEquationLatex: String.raw`\text{DSR} = \Phi\!\left(\frac{(\widehat{\text{SR}} - \widehat{\text{SR}}_0)\sqrt{T - 1}}{\sqrt{1 - \hat{\gamma}_3 \widehat{\text{SR}} + \frac{\hat{\gamma}_4 - 1}{4}\widehat{\text{SR}}^2}}\right) \quad (\text{per-bar }\widehat{\text{SR}},\,\widehat{\text{SR}}_0)`,
    whereAnalogyBreaks: String.raw`In collider physics (e.g., Higgs discovery at CERN), the laws of particle physics do not mutate after you publish your trigger cut, and detector events are i.i.d. Financial datasets violate both: observations overlap temporally (autocorrelated labels), regimes shift non-stationarily, and once an alpha signal becomes crowded, adversarial market participants arbitrage it away—turning yesterday's signal into tomorrow's crowded unwind.`,
  },
  sections: [
    {
      id: 'm5-s1-low-snr-world',
      title: '5.1 The Low-SNR Universe: Why R^2 = 0.002 Can Print a Sharpe 2+ Strategy',
      markdownAndMath: String.raw`When physicists or Kaggle Grandmasters enter financial machine learning, their first reaction is shock: "My model's out-of-sample $R^2$ on 5-day stock returns is only $0.0025$ (0.25%)—it's broken!"

In image recognition or physical sensor calibration, $R^2 = 0.0025$ is useless. In cross-sectional quantitative finance, **$R^2 = 0.0025$ is a gold mine**. For a **well-calibrated, positively signed linear forecast** ($\mathbb{E}[y \mid \hat{y}] = \hat{y}$), here is the connection to the Fundamental Law from Module 4:

$$\text{IC}_{\text{Pearson}} = \sqrt{R^2} = \sqrt{0.0025} = 0.05$$

*(Important caveat: out-of-sample $R_{\text{OOS}}^2$ can be **strictly negative** even when $\text{IC} > 0$ if predictions are biased or over-scaled, because $R^2$ penalizes amplitude errors whereas correlation does not! Also, under bivariate normality, Spearman Rank IC satisfies $\text{IC}_{\text{Spearman}} = \frac{6}{\pi}\arcsin(\text{IC}_{\text{Pearson}}/2) \approx 0.955\,\text{IC}_{\text{Pearson}}$.)*

Now plug $\text{IC} = 0.05$ into a market-neutral equity strategy trading $N = 500$ stocks over $50$ independent 5-day horizons per year ($\text{BR}_{\text{eff}} \approx 5{,}000$, $\text{TC} = 0.7$):

$$\text{IR} \approx 0.05 \times \sqrt{5{,}000} \times 0.7 \approx 2.47!$$

That low signal-to-noise ratio ($\text{SNR} \sim 10^{-3}$ to $10^{-2}$ per observation) transforms **every rule of machine learning**:
1. **Variance dominates bias:** A deep 10-layer neural network or an unconstrained depth-12 gradient-boosted tree has millions of degrees of freedom—it will instantly memorize the $99.75\%$ noise component and collapse out-of-sample!
2. **Feature engineering & stationarity beat model complexity:** Raw price levels $P_t$ are non-stationary $I(1)$ processes. Feeding raw prices into a decision tree fails completely the moment a stock hits a new all-time high. Every feature must be transformed into a stationary, scale-free cross-sectional signal: **cross-sectional rank-Gauss (or winsorized $z$-score)** per date $t$:
   $$\tilde{x}_{i,t} = \Phi^{-1}\!\left(\frac{\operatorname{rank}_t(x_{i,t}) - 0.5}{N_t}\right)$$
   Rank-Gauss normalization simultaneously kills extreme outlier leverage, enforces exact cross-sectional stationarity across volatility regimes, and aligns seamlessly with linear and tree models.
3. **Target formulation matters:** Predicting raw total returns mixes $50\%$ noisy market beta into your target. Predicting **market/sector-residualized forward returns** (or volatility-scaled returns $r_{i,t\to t+h} / \hat{\sigma}_{i,t}$) dramatically boosts effective SNR.`,
      keyFormulas: [
        {
          label: 'From Tiny R^2 to Institutional Sharpe Ratio (Calibrated Forecasts)',
          latex: String.raw`\text{IC}_{\text{Pearson}} = \sqrt{R_{\text{OOS}}^2} \; (R_{\text{OOS}}^2 > 0,\;\text{calibrated}), \qquad \text{Sharpe} \approx \sqrt{R_{\text{OOS}}^2 \cdot \text{BR}_{\text{eff}}} \cdot \text{TC}`,
          intuition: 'For well-calibrated positive forecasts (note: uncalibrated models can have IC > 0 with R^2_OOS < 0, and Spearman IC ~ 0.955 * Pearson IC), a 0.1%–0.3% R^2 averages across BR independent bets into high Sharpe.',
        },
        {
          label: 'Cross-Sectional Rank-Gauss Feature Transform',
          latex: String.raw`\tilde{x}_{i,t} = \Phi^{-1}\!\left(\frac{\operatorname{rank}(x_{i,t}) - 0.5}{N_t}\right)`,
          intuition: 'Maps arbitrary fat-tailed, regime-drifting raw features onto an exact N(0,1) cross-sectional distribution every day with zero future lookahead.',
        },
      ],
      pitfallCallout: {
        title: 'Global Standardization Leaks Future Volatility and Mean Shifts',
        body: String.raw`Calling scikit-learn StandardScaler().fit_transform(X) on the entire dataset before splitting leaks future mean and variance from the test set into the training set! In cross-sectional equity panels, normalize **strictly within each date $t$** (cross-sectionally) or using strictly expanding/rolling trailing statistics up to $t$.`,
      },
      pythonSnippet: {
        title: 'Zero-Leakage Cross-Sectional Rank-Gauss Normalization & Vol-Scaled Targets',
        code: `import numpy as np
from scipy.stats import norm, rankdata

def cross_sectional_rank_gauss(X: np.ndarray) -> np.ndarray:
    """Apply date-by-date rank-Gauss transform on panel X of shape (T, N)."""
    T, N = X.shape
    out = np.empty_like(X, dtype=float)
    for t in range(T):
        ranks = rankdata(X[t], method="average")
        u = (ranks - 0.5) / N
        out[t] = norm.ppf(np.clip(u, 1e-6, 1.0 - 1e-6))
    return out

rng = np.random.default_rng(7)
raw_feat = np.exp(rng.normal(0.0, 2.0, size=(5, 100)))  # Heavy right-skewed factor
clean_feat = cross_sectional_rank_gauss(raw_feat)
print("Raw max/std:", round(raw_feat[0].max(), 1), "/", round(raw_feat[0].std(), 1))
print("Clean mean/std/max:", round(clean_feat[0].mean(), 3),
      round(clean_feat[0].std(), 3), round(clean_feat[0].max(), 2))`,
        explanation:
          'Transforms heavy-tailed, positive-skewed raw features date-by-date into exact standard normal cross-sections without touching future dates.',
      },
    },
    {
      id: 'm5-s2-purged-embargoed-cv',
      title: '5.2 Why Standard K-Fold Leaks Catastrophically: Purged & Embargoed Walk-Forward CV',
      markdownAndMath: String.raw`Standard shuffled $K$-Fold Cross-Validation is **fundamentally invalid** in financial time series—even on pure white noise! Why? Two lethal leakage mechanisms (formalized by Marcos López de Prado in *Advances in Financial Machine Learning*):

**1. Overlapping Label Leakage (Requires Purging):**
Suppose your ML model predicts the $h = 5$-day forward return $y_t = \ln(S_{t+5}/S_t)$ at every daily timestamp $t$. Notice that $y_t$ and $y_{t+1}$ share **4 out of 5 exact same daily return increments** ($r_{t+2}, r_{t+3}, r_{t+4}, r_{t+5}$)!
If $t+1$ falls in the training fold while $t$ falls in the validation fold (which happens constantly in shuffled K-Fold, and at fold boundaries in naive K-Fold!), the training label directly reveals 80% of the validation target. A flexible model (tree, k-NN, neural net) simply memorizes nearby timestamps and posts fake out-of-sample $R^2 = 0.40$ on pure Brownian motion!

**2. Serial Feature Autocorrelation Leakage (Requires Embargoing):**
Even after **purging** all training samples whose target window $[t, t+h]$ overlaps any test observation's window $[t_{\text{test}}, t_{\text{test}}+h]$, slow-moving features (like 20-day volatility or 60-day momentum) right *after* a test fold remain strongly correlated with test-period realizations. Therefore, when training data appears *after* a test fold (e.g., Combinatorial Purged CV), you must drop an additional **embargo buffer** of $e$ observations immediately following the test block.

**Institutional Gold Standard — Purged Walk-Forward & Combinatorial Purged CV:**
In **Purged Expanding/Rolling Walk-Forward CV**:
- Train strictly on $[0,\; t_{\text{split}} - h]$ so the last training target ends *before* $t_{\text{split}}$ begins!
- Optionally insert an embargo gap $e \ge h$ between train and validation.
- Step forward chronologically across $K$ non-overlapping test windows $[t_k, t_{k+1})$, collecting strictly causal out-of-sample predictions across the entire history.`,
      keyFormulas: [
        {
          label: 'Exact Overlap / Purging Condition for Horizon-h Targets',
          latex: String.raw`\text{Purge train sample } i \iff (t_i,\; t_i + h] \cap (t_{\text{val,start}},\; t_{\text{val,end}} + h] \neq \emptyset`,
          intuition: 'Using half-open return-increment intervals (t, t+h], no training observation whose forward returns peek into the validation period may remain in the training set (t_i + h = t_val_start shares zero return increments).',
        },
        {
          label: 'Purged + Embargoed Walk-Forward Boundary',
          latex: String.raw`\mathcal{I}_{\text{train}} = \{t : t + h \le t_{\text{val,start}}\}, \qquad \mathcal{I}_{\text{embargo}} = \{t : t_{\text{val,end}} < t \le t_{\text{val,end}} + e\}`,
          intuition: 'Guarantees strict causality: when making the very first test prediction at t_val_start, every single training label has already been realized in the real world.',
        },
      ],
      pitfallCallout: {
        title: 'Never Tune Hyperparameters on the Final Test Set (Nested Walk-Forward)',
        body: String.raw`If you run 50 hyperparameter configurations across your walk-forward backtest and pick the one with the highest OOS Sharpe, your "out-of-sample" period has just become an **in-sample validation set**! Use an inner purged CV loop to pick regularization strength $\alpha$ or tree depth, and reserve the untouched final holdout period strictly for one-shot evaluation.`,
      },
      pythonSnippet: {
        title: 'Purged & Embargoed Walk-Forward Time-Series Splitter',
        code: `import numpy as np

def purged_walk_forward_splits(n_dates: int, n_splits: int = 5,
                               horizon: int = 5, embargo: int = 5,
                               min_train: int = 252):
    """Yield (train_idx, test_idx) with strict purging of horizon-h overlapping labels."""
    usable = n_dates - min_train
    step_size = usable // n_splits
    for k in range(n_splits):
        test_start = min_train + k * step_size
        # Include any trailing remainder dates in the final fold instead of dropping them
        test_end = n_dates if k == n_splits - 1 else min(n_dates, test_start + step_size)
        # Purge: every training label (t, t + horizon] must finish before test_start
        # (Here embargo acts as an extra conservative pre-test buffer; in K-Fold/CPCV it follows test_end.)
        train_end = max(0, test_start - horizon - embargo)
        train_idx = np.arange(0, train_end)
        test_idx = np.arange(test_start, test_end)
        if len(train_idx) > 0 and len(test_idx) > 0:
            yield train_idx, test_idx

for fold, (tr, te) in enumerate(purged_walk_forward_splits(1000, n_splits=4, horizon=5, embargo=5)):
    print(f"Fold {fold}: train=[{tr[0]}..{tr[-1]}], gap={te[0]-tr[-1]-1}d, test=[{te[0]}..{te[-1]}]")`,
        explanation:
          'Guarantees zero target-overlap leakage by keeping all trailing dates in the final fold and enforcing an explicit horizon + conservative pre-test embargo separation between expanding train and causal test folds (distinct from post-test embargo in bidirectional K-Fold/CPCV).',
      },
    },
    {
      id: 'm5-s3-models-in-finance',
      title: '5.3 Model Bias-Variance Trade-off: Ridge L2 vs. Shallow GBDTs vs. Deep Learning',
      markdownAndMath: String.raw`Which model architectures actually survive in low-SNR daily/weekly quantitative equities? The answer surprises ML researchers trained on ImageNet: **heavy regularization is king**.

1. **Ridge Regression ($L_2$-Penalized Linear Model) — The Unbeatable Baseline:**
   $$\hat{\boldsymbol{\beta}}_{\text{Ridge}} = \arg\min_{\boldsymbol{\beta}} \|\mathbf{y} - X\boldsymbol{\beta}\|_2^2 + \lambda \|\boldsymbol{\beta}\|_2^2 = (X^\top X + \lambda I)^{-1} X^\top \mathbf{y}$$
   Why does Ridge dominate so many quant alpha pipelines? Because when features are rank-Gauss normalized and collinear (e.g., 5-day, 10-day, and 20-day momentum), $L_2$ regularization shrinks noisy small-eigenvalue feature directions smoothly—the exact dual of RMT covariance shrinkage! Under linear-Gaussian weak signals, Ridge is **Bayes-optimal**.
2. **Shallow Gradient-Boosted Decision Trees (LightGBM / XGBoost with Strong Constraints):**
   Real markets do contain modest **nonlinear interactions**—for example, short-term mean reversion works far better when volatility is elevated or when earnings are *not* imminent, and saturates in the tails. Shallow GBDTs (max depth $2$–$4$, high minimum leaf samples $\ge 200$, low learning rate $\eta \le 0.03$, column subsampling $0.5$, strong $L_2$ leaf penalty) capture clean interaction terms without memorizing noise.
3. **Why Vanilla Deep Learning Often Underperforms on Tabular Daily Alphas:**
   With only $\sim 2{,}500$ trading days in a decade and $p \sim 100$ features, neural networks have massive variance unless heavily constrained (tiny hidden widths, heavy dropout/weight decay, strong inductive biases). Where *does* Deep Learning shine in quant finance? High-frequency **Limit Order Book (LOB)** tensors (billions of tick events, CNN/Transformer/State-Space architectures) and **unstructured alternative data** (LLM embeddings of earnings transcripts, satellite imagery, news sentiment) where sample counts are huge or inputs are non-tabular.`,
      keyFormulas: [
        {
          label: 'Ridge Spectral Shrinkage Operator',
          latex: String.raw`\hat{\boldsymbol{\beta}}_{\text{Ridge}} = \sum_{j=1}^{p} \frac{\sigma_j}{\sigma_j^2 + \lambda}(\mathbf{u}_j^\top \mathbf{y})\,\mathbf{v}_j`,
          intuition: 'Smoothly damps collinear feature singular values sigma_j^2 << lambda, preventing multicollinearity from blowing up alpha weights.',
        },
        {
          label: 'GBDT Regularized Split Gain Objective',
          latex: String.raw`\mathcal{L}_{\text{split}} = \frac{1}{2}\left[\frac{G_L^2}{H_L + \lambda_{\text{leaf}}} + \frac{G_R^2}{H_R + \lambda_{\text{leaf}}} - \frac{(G_L + G_R)^2}{H_L + H_R + \lambda_{\text{leaf}}}\right] - \gamma_{\text{split}}`,
          intuition: 'Setting large lambda_leaf and gamma_split forces trees to split only on statistically robust cross-sectional regimes rather than individual outlier days.',
        },
      ],
      pitfallCallout: {
        title: 'Optimize for Cross-Sectional IC / Risk-Adjusted Return, Not Raw Global MSE',
        body: String.raw`Raw MSE loss $\sum_{t,i}(y_{i,t} - \hat{y}_{i,t})^2$ weights high-volatility crash days (like March 2020, where $y^2$ is $25\times$ larger!) 25 times more heavily than normal regimes! A model trained on unscaled MSE effectively fits only 2008 and 2020. Always standardize targets cross-sectionally by trailing stock volatility (or date volatility) so every trading regime contributes equally to the loss.`,
      },
      pythonSnippet: {
        title: 'Closed-Form Cross-Sectional Ridge Alpha Model with IC Evaluation',
        code: `import numpy as np
from scipy.stats import spearmanr

def fit_predict_ridge(X_train: np.ndarray, y_train: np.ndarray,
                      X_test: np.ndarray, lam: float = 1e3) -> np.ndarray:
    """Fast numerically stable Ridge regression via linear solve."""
    p = X_train.shape[1]
    A = X_train.T @ X_train + lam * np.eye(p)
    b = X_train.T @ y_train
    beta = np.linalg.solve(A, b)
    return X_test @ beta

def make_collinear_panel(rng: np.random.Generator, n: int) -> tuple[np.ndarray, np.ndarray]:
    """Generate 2 latent alpha factors via 5 strongly collinear noisy proxies each (rho ~ 0.96) + 5 noise features."""
    z = rng.standard_normal((n, 2))
    blk1 = z[:, [0]] + 0.2 * rng.standard_normal((n, 5))
    blk2 = z[:, [1]] + 0.2 * rng.standard_normal((n, 5))
    noise = rng.standard_normal((n, 5))
    X = np.hstack([blk1, blk2, noise])
    # Low-SNR true alpha: Pearson IC ~ sqrt(0.03^2 + 0.025^2) = 0.039 (Spearman ~ 0.037)
    y = 0.030 * z[:, 0] - 0.025 * z[:, 1] + rng.standard_normal(n)
    return X, y

rng = np.random.default_rng(4)
X_tr, y_tr = make_collinear_panel(rng, n=1_500)
X_te, y_te = make_collinear_panel(rng, n=20_000)

for lam in [1e-3, 1e3, 1e4]:
    pred = fit_predict_ridge(X_tr, y_tr, X_te, lam=lam)
    ic = float(spearmanr(pred, y_te).statistic)
    print(f"lambda={lam:7.1e} -> OOS Rank IC = {ic:.4f}")`,
        explanation:
          'On collinear features (unlike isotropic i.i.d. X where Ridge merely rescales OLS and leaves Spearman rank order unchanged), strong L2 regularization damps small noisy singular values and lifts OOS Rank IC from 0.0095 (OLS, lambda=1e-3) to 0.0215 (1e3) and 0.0263 (1e4).',
      },
    },
    {
      id: 'm5-s4-evaluation-dsr',
      title: '5.4 Signal Diagnostics: Rank IC, ICIR, IC Decay & the Deflated Sharpe Ratio',
      markdownAndMath: String.raw`In institutional quant research, you **never** judge an alpha solely by a single backtest equity curve. Before any signal reaches capital allocation, it passes a strict statistical gauntlet:

1. **Daily Cross-Sectional Rank IC & ICIR:**
   On each date $t$, compute the Spearman rank correlation between predicted alpha and forward returns across all $N_t$ stocks:
   $$\text{IC}_t = \operatorname{Corr}_{\text{Spearman}}(\hat{\boldsymbol{\alpha}}_t, \mathbf{r}_{t \to t+h}), \qquad \text{ICIR} = \frac{\overline{\text{IC}}}{\operatorname{Std}(\text{IC}_t)} \cdot \sqrt{\frac{252}{h_{\text{eff}}}}$$
   Rank IC is invariant to monotonic rescaling and immune to single-stock takeover outliers. Checking the **cumulative IC plot** over time reveals immediately whether alpha is steady or concentrated in one lucky quarter.
2. **IC Decay Profile (Alpha Horizon Curve):**
   Compute $\text{IC}(h)$ for horizons $h = 1, 2, 5, 10, 20, 60$ days. A fast-decaying IC ($\text{IC}(1) = 0.04, \text{IC}(5) = 0.005$) demands ultra-low execution costs and high turnover; a slow-decaying IC ($\text{IC}(1) = 0.02, \text{IC}(20) = 0.018$) scales to billions of dollars in capacity with low turnover!
3. **Deflated Sharpe Ratio (DSR — Bailey & López de Prado, 2014):**
   Physicists know the **Look-Elsewhere Effect**: if you search $M = 100$ independent candidate strategies (or hyperparameter grids) on pure random noise, the maximum spurious Sharpe ratio you will stumble upon by pure luck is:
   $$\widehat{\text{SR}}_0(M) \approx \sqrt{\operatorname{Var}(\{\widehat{\text{SR}}_m\})}\left[(1 - \gamma_{\text{EM}})\Phi^{-1}\!\left(1 - \frac{1}{M}\right) + \gamma_{\text{EM}}\Phi^{-1}\!\left(1 - \frac{1}{M e}\right)\right]$$
   where $\gamma_{\text{EM}} \approx 0.5772$ is the Euler-Mascheroni constant! Furthermore, non-Gaussian skewness $\hat{\gamma}_3$ and **raw (Pearson, non-excess) kurtosis** $\hat{\gamma}_4$ ($\text{Gaussian} = 3$, *not* excess kurtosis) inflate the variance of the **non-annualized (per-bar)** sample Sharpe estimator (Lo / Mertens formula):
   $$\operatorname{Var}(\widehat{\text{SR}}) = \frac{1 - \hat{\gamma}_3 \widehat{\text{SR}} + \frac{\hat{\gamma}_4 - 1}{4}\widehat{\text{SR}}^2}{T - 1} \qquad (\widehat{\text{SR}}\text{ must be per-bar, NOT annualized!})$$
   The **Deflated Sharpe Ratio** $\text{DSR} = \Phi\!\left(\frac{\widehat{\text{SR}} - \widehat{\text{SR}}_0(M)}{\sqrt{\operatorname{Var}(\widehat{\text{SR}})}}\right)$ (with both $\widehat{\text{SR}}$ and $\widehat{\text{SR}}_0(M)$ in **per-bar** units) is a **frequentist** $1 - p$-value testing the one-sided null hypothesis $H_0: \text{SR} \le \widehat{\text{SR}}_0(M)$ after correcting for fat tails, skewness, and $M$ trials of data-mining. *(Note: it is **not** a Bayesian posterior probability that true Sharpe is positive, which would also require specifying a prior probability $\mathbb{P}(H_1)$ of genuine alpha!)*`,
      keyFormulas: [
        {
          label: 'Mertens Non-Normal Per-Bar Sharpe Ratio Standard Error',
          latex: String.raw`\text{SE}(\widehat{\text{SR}}) = \sqrt{\frac{1 - \hat{\gamma}_3\,\widehat{\text{SR}} + \frac{\hat{\gamma}_4 - 1}{4}\widehat{\text{SR}}^2}{T - 1}} \quad (\text{per-bar }\widehat{\text{SR}};\; \hat{\gamma}_4 = \text{Pearson kurtosis})`,
          intuition: 'Always plug non-annualized per-bar SR and raw Pearson kurtosis (Gaussian = 3, not excess kurtosis) into Mertens SE. Negatively skewed, fat-tailed strategies carry much wider Sharpe uncertainty.',
        },
        {
          label: 'Deflated Sharpe Ratio (DSR — Frequentist 1 - p vs. SR_0)',
          latex: String.raw`\text{DSR} = \Phi\!\left(\frac{\widehat{\text{SR}} - \widehat{\text{SR}}_0(M)}{\text{SE}(\widehat{\text{SR}})}\right) \quad (\text{per-bar }\widehat{\text{SR}},\,\widehat{\text{SR}}_0)`,
          intuition: 'Frequentist one-sided test statistic (1 - p-value) against H_0: SR <= SR_0(M) accounting for M trials and non-normal returns (not a Bayesian posterior probability).',
        },
      ],
      pitfallCallout: {
        title: 'Never Ignore Negative Skewness When Annualizing Short-Track-Record Sharpes',
        body: String.raw`A strategy with 2 years of daily data ($T = 504$), raw annualized Sharpe $1.5$, skewness $\hat{\gamma}_3 = -2.0$, and kurtosis $\hat{\gamma}_4 = 15$ has a much wider confidence interval than naive $1/\sqrt{T}$. Worse, if it was selected as the winner out of $M = 200$ hyperparameter experiments, $\widehat{\text{SR}}_0(200)$ easily exceeds $1.2$, collapsing its Deflated Sharpe probability well below $95\%$!`,
      },
      pythonSnippet: {
        title: 'Computing the Bailey-Lopez de Prado Deflated Sharpe Ratio (DSR)',
        code: `import numpy as np
from scipy.stats import norm, skew, kurtosis

def deflated_sharpe_ratio(returns: np.ndarray, n_trials: int = 1,
                          sr_trials_std: float | None = None) -> dict[str, float]:
    """Compute non-annualized and annualized SR, expected max noise SR0, and DSR."""
    r = np.asarray(returns, dtype=float)
    T = len(r)
    sr_bar = float(np.mean(r) / np.std(r, ddof=1))  # per-bar SR
    g3 = float(skew(r))
    g4 = float(kurtosis(r, fisher=False))  # non-excess kurtosis (Gaussian = 3)

    if n_trials <= 1:
        sr0 = 0.0
    else:
        euler = 0.5772156649
        sigma_sr = sr_trials_std if sr_trials_std is not None else 1.0 / np.sqrt(T - 1)
        sr0 = sigma_sr * ((1 - euler) * norm.ppf(1 - 1 / n_trials)
                          + euler * norm.ppf(1 - 1 / (n_trials * np.e)))

    se_sr = np.sqrt(max(1e-12, (1.0 - g3 * sr_bar + 0.25 * (g4 - 1.0) * sr_bar**2) / (T - 1)))
    dsr = float(norm.cdf((sr_bar - sr0) / se_sr))
    return {"ann_sr": float(sr_bar * np.sqrt(252)), "ann_sr0": float(sr0 * np.sqrt(252)), "dsr": dsr}

rng = np.random.default_rng(4)
daily_r = rng.normal(0.0007, 0.01, size=504)  # ~1.10 realized annualized SR over 2 years
print("1 trial  :", {k: round(v, 3) for k, v in deflated_sharpe_ratio(daily_r, n_trials=1).items()})
print("100 trials:", {k: round(v, 3) for k, v in deflated_sharpe_ratio(daily_r, n_trials=100).items()})`,
        explanation:
          'Shows how a realized 1.103 annualized Sharpe over 2 years looks decent on a single test (DSR = 0.940 > 0.90) but collapses to DSR = 0.166 (hurdle ann_sr0 = 1.791) once penalized for searching 100 independent noise trials.',
      },
    },
  ],
  quizzes: [
    {
      id: 'm5-q1',
      difficulty: 'Conceptual',
      prompt: String.raw`You are training an ML model to predict 10-day overlapping forward log-returns $y_t = \ln(S_{t+10}/S_t)$ on daily equity bars. Why does standard 5-fold shuffled cross-validation produce a wildly inflated out-of-sample $R^2$ even when true alpha is identically zero?`,
      options: [
        String.raw`Because $K = 5$ is too small for daily data.`,
        String.raw`Because adjacent timestamps $t$ and $t+1$ share 9 out of 10 daily return increments; shuffling places $t+1$ in train and $t$ in validation, leaking 90% of the validation target directly through nearby training labels.`,
        String.raw`Because log-returns are non-negative.`,
        String.raw`Because Ridge regression overfits when $N > p$.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Overlapping $h$-day return targets have massive mechanical serial correlation ($\operatorname{Corr}(y_t, y_{t+1}) \approx 1 - 1/h = 0.90$). Shuffled K-Fold splits adjacent correlated observations across train and validation, letting flexible learners interpolate the validation target straight from neighboring training labels. Purging overlapping windows removes this leakage.`,
    },
    {
      id: 'm5-q2',
      difficulty: 'Derivation',
      prompt: String.raw`A daily cross-sectional alpha achieves an out-of-sample $R^2 = 0.0016$ ($0.16\%$) on a market-neutral universe with effective breadth $\text{BR} = 2{,}500$ independent bets/year and transfer coefficient $\text{TC} = 0.80$. What is its approximate annualized Information Ratio?`,
      options: [
        String.raw`$\text{IR} \approx 0.08$`,
        String.raw`$\text{IR} \approx 1.60$`,
        String.raw`$\text{IR} \approx 3.20$`,
        String.raw`$\text{IR} \approx 0.40$`,
      ],
      correctIndex: 1,
      explanation: String.raw`First convert $R^2$ to Information Coefficient: $\text{IC} = \sqrt{0.0016} = 0.04$. Then apply the Fundamental Law: $\text{IR} = \text{IC}\cdot\sqrt{\text{BR}}\cdot\text{TC} = 0.04 \times \sqrt{2500} \times 0.80 = 0.04 \times 50 \times 0.80 = 1.60$.`,
    },
    {
      id: 'm5-q3',
      difficulty: 'QR Interview',
      prompt: String.raw`Two trading strategies both exhibit an annualized Sharpe ratio of $1.50$ over $T = 756$ daily returns (3 years), each discovered on the very first hypothesis ($M = 1$). Strategy A has Gaussian returns ($\gamma_3 = 0, \gamma_4 = 3$), while Strategy B is a short-volatility strategy with $\gamma_3 = -2.5$ and $\gamma_4 = 15$. Which statement is true about their statistical significance?`,
      options: [
        String.raw`Both have identical $t$-statistics because $\widehat{\text{SR}}$ and $T$ are identical.`,
        String.raw`Strategy B has a LARGER Sharpe standard error and LOWER Deflated Sharpe Ratio because both negative skewness ($-\gamma_3 \widehat{\text{SR}} > 0$) and heavy-tailed raw (Pearson) kurtosis ($\frac{\gamma_4 - 1}{4}\widehat{\text{SR}}^2$) inflate $\operatorname{Var}(\widehat{\text{SR}})$.`,
        String.raw`Strategy B has a SMALLER Sharpe standard error because negative skewness reduces upside variance.`,
        String.raw`Kurtosis only affects the Sharpe variance if $\widehat{\text{SR}} = 0$.`,
      ],
      correctIndex: 1,
      explanation: String.raw`By Mertens' formula, $\operatorname{SE}(\widehat{\text{SR}}) = \sqrt{\frac{1 - \gamma_3\widehat{\text{SR}} + \frac{\gamma_4 - 1}{4}\widehat{\text{SR}}^2}{T-1}}$. Because $\widehat{\text{SR}} > 0$, negative skewness ($\gamma_3 < 0$) makes $-\gamma_3\widehat{\text{SR}} > 0$, and heavy tails ($\gamma_4 = 15 > 3$) further inflate the numerator, reducing Strategy B's true statistical significance.`,
    },
    {
      id: 'm5-q4',
      difficulty: 'Conceptual',
      prompt: String.raw`Why is **cross-sectional Rank-Gauss normalization** preferred over global Z-score standardization for multi-year equity alpha features?`,
      options: [
        String.raw`It preserves exact dollar prices across years.`,
        String.raw`It eliminates future lookahead from global mean/variance, neutralizes regime-dependent feature volatility shifts, and bounds outlier leverage strictly within each date $t$.`,
        String.raw`It increases the variance of extreme outliers so GBDTs can split on them more easily.`,
        String.raw`It automatically makes overlapping forward targets independent.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Global standardization uses full-sample statistics (lookahead bias) and still lets 10-sigma outlier stocks dominate linear regression slopes. Cross-sectional Rank-Gauss uses only date-$t$ information to map every date's cross-section onto an identical $\mathcal{N}(0,1)$ distribution.`,
    },
  ],
  codeLab: {
    id: 'm5-lab-purged-cv',
    title: 'Implement Purged & Embargoed Walk-Forward CV and Deflated Sharpe Ratio',
    repoPath: 'quantlab/capstone/purged_cv.py',
    objective:
      'Build the leak-proof Purged Walk-Forward time-series splitter and the Bailey-Lopez de Prado Deflated Sharpe Ratio evaluator used in the CV Capstone pipeline.',
    starterCode: `import numpy as np
from scipy.stats import norm, skew, kurtosis


def make_purged_walk_forward_folds(
    n_dates: int, n_splits: int, horizon: int, embargo: int, min_train: int
) -> list[tuple[np.ndarray, np.ndarray]]:
    """Return list of (train_indices, test_indices) with zero overlap leakage."""
    # TODO: Ensure max(train_idx) + horizon + embargo < min(test_idx) for every fold
    raise NotImplementedError("Implement purged walk-forward folds")


def compute_deflated_sharpe(daily_returns: np.ndarray, n_trials: int) -> float:
    """Return DSR probability in [0, 1] accounting for skewness, kurtosis, and n_trials."""
    # TODO: Implement Bailey-Lopez de Prado DSR using Mertens SE and extreme-value SR0
    raise NotImplementedError("Implement Deflated Sharpe Ratio")
`,
    solutionCode: `import numpy as np
from scipy.stats import norm, skew, kurtosis


def make_purged_walk_forward_folds(
    n_dates: int, n_splits: int, horizon: int, embargo: int, min_train: int
) -> list[tuple[np.ndarray, np.ndarray]]:
    """Return list of (train_indices, test_indices) with zero overlap leakage."""
    usable = n_dates - min_train
    if usable <= 0 or n_splits <= 0:
        raise ValueError("Invalid n_dates / min_train / n_splits configuration")
    step = usable // n_splits
    folds: list[tuple[np.ndarray, np.ndarray]] = []
    for k in range(n_splits):
        test_start = min_train + k * step
        test_end = n_dates if k == n_splits - 1 else min(n_dates, test_start + step)
        train_end = test_start - horizon - embargo
        if train_end <= 0:
            continue
        folds.append((np.arange(0, train_end, dtype=int), np.arange(test_start, test_end, dtype=int)))
    return folds


def compute_deflated_sharpe(daily_returns: np.ndarray, n_trials: int) -> float:
    """Return DSR probability in [0, 1] accounting for skewness, kurtosis, and n_trials."""
    r = np.asarray(daily_returns, dtype=float)
    T = len(r)
    std = float(np.std(r, ddof=1))
    if T < 3 or std <= 1e-12:
        return 0.0
    sr = float(np.mean(r) / std)
    g3 = float(skew(r))
    g4 = float(kurtosis(r, fisher=False))

    if n_trials <= 1:
        sr0 = 0.0
    else:
        euler = 0.5772156649
        sigma_sr = 1.0 / np.sqrt(T - 1.0)
        sr0 = sigma_sr * (
            (1.0 - euler) * norm.ppf(1.0 - 1.0 / n_trials)
            + euler * norm.ppf(1.0 - 1.0 / (n_trials * np.e))
        )
    se = np.sqrt(max(1e-12, (1.0 - g3 * sr + 0.25 * (g4 - 1.0) * sr**2) / (T - 1.0)))
    return float(norm.cdf((sr - sr0) / se))
`,
    mathHintLatex: String.raw`t_{\text{train,max}} + h + e < t_{\text{test,min}}, \qquad \text{DSR} = \Phi\!\left(\frac{\widehat{\text{SR}} - \widehat{\text{SR}}_0(M)}{\sqrt{\frac{1 - \hat{\gamma}_3\widehat{\text{SR}} + \frac{\hat{\gamma}_4 - 1}{4}\widehat{\text{SR}}^2}{T - 1}}}\right) \; (\text{per-bar }\widehat{\text{SR}},\,\widehat{\text{SR}}_0)`,
    verificationCommand: String.raw`python -m unittest quantlab.tests.test_capstone.TestCapstonePipeline.test_03_purged_cv_zero_overlap_invariants quantlab.tests.test_capstone.TestCapstonePipeline.test_08_backtest_and_dsr_bounds -v`,
  },
};
