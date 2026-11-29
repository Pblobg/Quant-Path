# Quant Researcher CV & Interview Defense Guide (For Physics Students)

A tactical guide to turning the **QuantPath Flagship Capstone** (`quantlab/capstone/`) into an interview-generating Quantitative Researcher (QR) resume entry and surviving deep technical grilling at top systematic funds (Citadel, Two Sigma, Jane Street, D. E. Shaw, Hudson River Trading, Jump, Millennium, Point72).

---

## 1. Why 95% of Student Quant Projects Fail Resume Screens

Hiring committees at systematic hedge funds and prop shops scan hundreds of student resumes carrying "LSTM Stock Price Predictor" or "S&P 500 Moving Average Backtest." Almost all of them are rejected in under 15 seconds for six predictable red flags:

1. **Overlapping-Label & Lookahead Leakage**: Running `sklearn.model_selection.KFold(shuffle=True)` on multi-day forward returns (or standardizing features using full-sample `StandardScaler`) leaks future volatility and adjacent return shocks into the training folds. As proven directly in `quantlab/capstone/purged_cv.py`, Naive Random 5-Fold CV on **100% pure white noise** ($R^2 = 0$) manufactures a fake Sharpe Ratio of **+10.08** (Rank IC **+0.411**), whereas Purged & Embargoed Walk-Forward CV collapses it to **-0.63** (Rank IC **+0.020**).
2. **Zero Transaction Cost / Zero Turnover Modeling**: High-frequency short-term reversal signals look extraordinary gross of costs, then collapse net of realistic spread, borrow, and quadratic market impact. Without an explicit turnover penalty in the optimizer, even a strong alpha signal drops from **2.04** Net Sharpe (TC-aware ADMM) to **0.53** (Raw Sample-Cov Markowitz) or **0.81** (Naive Decile).
3. **Naive Sample Covariance Inversion**: Estimating an $80 \times 80$ covariance matrix from 252 daily returns puts you in the high-dimensional Marchenko–Pastur regime ($q = N/T = 0.3175$). Inverting noisy smallest eigenvalues explodes out-of-sample variance and turnover.
4. **Black-Box Overparameterized ML in Low-SNR Markets**: Daily equity cross-sectional $R^2$ is typically $0.002 - 0.004$ (not $0.95$). Deep neural nets and unconstrained trees memorize idiosyncratic noise; disciplined SVD L2 Ridge and depth-2 regularized trees dominate out-of-sample.
5. **Survivorship-Biased Retail Datasets**: Pulling current S&P 500 constituents from `yfinance` implicitly conditions on future winners. A serious quant either uses point-in-time constituent universes (CRSP/Compustat) or explicitly states a calibrated causal laboratory DGP when isolating methodological properties.
6. **Single-Sharpe Data Snooping**: Reporting one backtest Sharpe without accounting for non-normal skewness/kurtosis and the number of model specifications tried ($M_{\text{trials}}$). Institutional QRs report the **Bailey–López de Prado Deflated Sharpe Ratio (DSR)** and **Newey–West HAC $t$-statistics**.

---

## 2. Translating Your Physics Training Into Quant Research Edge

Physics students have an unfair advantage in QR interviews—*if* you frame your toolkit in quantitative finance language rather than abstract physics jargon:

| Physics Concept | Direct Quantitative Finance Mapping (Used in This Capstone) |
| :--- | :--- |
| **Random Matrix Theory (Wigner / Marchenko–Pastur)** | Noise-vs-signal spectral separation of empirical correlation matrices (`risk_optimizer.py`), cutting $\kappa(\Sigma)$ from **184.1 $\to$ 84.9** and GMV OOS vol from **13.28% $\to$ 12.16%**. |
| **Ornstein–Uhlenbeck / Langevin Dynamics** | Sector-neutral 5-day short-term mean reversion and liquidity-shock capitulation dynamics (`universe.py`, `features.py`). |
| **Variational Principles & KKT Duals** | Exact Euclidean projection onto the dollar-neutral, leverage- and position-bounded polytope $\mathcal{C}$ via safeguarded Newton–bisection inside 2-block ADMM (`risk_optimizer.py`). |
| **SVD / Tikhonov Regularization** | Economy QR-SVD L2 Ridge regression stabilizing collinear momentum/volatility features under inner Purged K-Fold CV (`alpha_models.py`). |
| **Error Propagation & Multiple-Hypothesis Testing** | Newey–West HAC standard errors for overlapping $h=5$-day returns and Bailey–López de Prado Deflated Sharpe Ratio (`backtest_stats.py`). |

---

## 3. Copy-Ready CV Bullets (LaTeX & Markdown)

All numbers below are strictly verified from `python -m quantlab.capstone.run_capstone` (`N=80`, `T=1260`, `756` OOS days, `8 bps` one-way linear cost + quadratic market impact, `true daily R² = 0.0026`).

### LaTeX Version (Jake's Resume / Standard Quant LaTeX Template)

```latex
\resumeProjectHeading
  {\textbf{Cross-Sectional Statistical Arbitrage Research Pipeline} $|$ \emph{Python, NumPy, SciPy, Pandas, ReportLab}}{2026}
  \resumeItemListStart
    \resumeItem{Engineered a strictly causal 10-feature point-in-time cross-sectional alpha pipeline over an 80-equity, 5-year multi-factor panel (GARCH(1,1) vol clustering, Student-$t$ tails, daily $R^2=0.26\%$); proved via Monte Carlo on pure white noise ($R^2=0$) that Naive 5-Fold CV manufactures a spurious Sharpe of $+10.08$ vs.\ $-0.63$ under Purged \& Embargoed Walk-Forward CV ($h=5$d, $e=5$d).}
    \resumeItem{Implemented pure-NumPy vectorized alpha estimators from scratch---SVD L2 Ridge (inner Purged K-Fold $\lambda$-tuning), depth-2 quantile-split GBDT capturing non-linear liquidity-shock $\times$ reversal interactions, and a lagged Rank-IC Weighted Ensemble---improving OOS 5-day Rank IC from $0.0497$ (OLS, HAC $t=6.38$) to $0.0547$ (Ensemble, ICIR $=0.44$, HAC $t=6.90$).}
    \resumeItem{Built a Marchenko--Pastur Constant-Residual Random Matrix Theory covariance cleaner ($q=0.318$, $\lambda_+=1.584$) scaled by 21d EWMA volatility, cutting median covariance condition number $2.2\times$ ($184.1 \to 84.9$) and lowering Global Minimum-Variance OOS annualized volatility by $112$ bps ($13.28\% \to 12.16\%$).}
    \resumeItem{Formulated an ADMM transaction-cost-aware convex optimizer ($L_1$ no-trade band + quadratic market impact, dollar-neutral, $\|w\|_1 \le 2.0$, $|w_i| \le 5\%$), achieving $2.04$ OOS Net Sharpe ($2.29$ Gross, $94.9\%$ Deflated Sharpe probability, $-12.7\%$ Max DD, $76.4$ bps breakeven TC) vs.\ $0.53$ for Sample-Cov Markowitz and $0.81$ for Naive Decile.}
  \resumeItemListEnd
```

### Markdown Version (GitHub / Portfolio / LinkedIn)

- **Anti-Leakage Research Architecture**: Built a strictly causal cross-sectional stat-arb research pipeline ($N=80$, $T=1260$, 756 OOS trading days, realistic daily $R^2=0.26\%$) with Purged & Embargoed Walk-Forward CV ($h=5$d, $e=5$d); demonstrated on pure white noise ($R^2=0$) that Naive Random K-Fold fabricates a **+10.08** Sharpe (IC **+0.411**) vs. **-0.63** (IC **+0.020**) under Purged CV.
- **From-Scratch Vectorized ML Alpha**: Implemented SVD L2 Ridge, pure-NumPy depth-2 quantile-split GBDT (discovering non-linear liquidity-shock $\times$ reversal and volatility-regime momentum interactions), and a strictly lagged EWMA Rank-IC Ensemble, improving 5-day OOS Rank IC from **0.0497** (OLS) to **0.0547** (Ensemble, ICIR **0.44**, Newey–West HAC $t=$ **6.90**).
- **Random Matrix Theory Risk Modeling**: Applied Marchenko–Pastur Constant-Residual Eigenvalue Clipping ($q=0.318$, $\lambda_+=1.584$) + 21d EWMA vol scaling on rolling 252-day correlations, reducing median condition number **2.2x** (**184.1 $\to$ 84.9**) and Global Minimum-Variance OOS volatility from **13.28% $\to$ 12.16%**.
- **TC-Aware Convex Execution & Multiple-Testing Control**: Solved the $L_1$/$L_2$ turnover-penalized constrained QP via 2-block ADMM with exact KKT polytope projection ($\sum w=0$, $\|w\|_1 \le 2.0$, $|w_i|\le 5\%$), delivering **2.04** Net Sharpe (**94.9%** Bailey–López de Prado Deflated Sharpe probability, **4.58%** daily one-way turnover, **76.4 bps** breakeven cost) vs. **0.53** (Sample Markowitz) and **0.81** (Naive Decile).

---

## 4. How to Extend With Your Own Real-Data Hypotheses

Before interviewing, run your own hypothesis extension so you can discuss genuine empirical failures and discoveries:

1. **Stooq Real-Equity Mode**: Run `python -m quantlab.capstone.run_capstone --stooq` to ingest daily US equity bars via stdlib `urllib.request`, then audit survivorship bias (Stooq lacks delisted tickers—explicitly mention this in interviews!).
2. **Point-in-Time Corporate & Macro Data**: Swap `universe.py` with CRSP/Compustat (via WRDS if your university has access) or Polygon.io / Tiingo daily adjusted bars plus delisting returns. Add earnings-announcement drift (SUE), analyst revision breadth, or short-interest borrow fees.
3. **Options-Implied & Microstructure Signals**: Add implied-vs-realized volatility spread ($\text{IV}_{30} - \text{RV}_{21}$), put-call skew, or intraday LOBSTER order-book imbalance aggregated to daily close.
4. **Pre-Register Hypotheses**: Track every feature family and hyperparameter grid you test in a research log, and feed the true total count $M_{\text{trials}}$ into `compute_deflated_sharpe_ratio()` so you never fool yourself.

---

## 5. Twelve Deep QR Interview Defense Q&As

### Q1. Why does standard K-Fold CV fail so catastrophically on 5-day forward returns, even when features are strictly causal?
**Answer:** When labels span $[t+1, t+5]$, adjacent dates $t-1$ and $t+1$ share 4 out of 5 exact daily return shocks with date $t$ (serial correlation $\approx 0.80$). Meanwhile, rolling trailing features (e.g. 20-day return or vol) share 19 out of 20 days between $t$ and $t\pm 1$. Shuffling dates places $t-1$ and $t+1$ in the training set while testing on $t$. Any flexible local estimator (kernel ridge, trees, k-NN) simply matches $x_t$ to its near-identical temporal neighbors $x_{t\pm 1}$ and copies their overlapping labels—manufacturing a +10.08 Sharpe on pure white noise. Purging removes all training indices $t_{\text{tr}} > t_{\text{test\_start}} - h$, and the 5-day embargo further isolates serial correlation in volatility/features.

### Q2. Why did you use Newey–West HAC standard errors for your Rank IC $t$-statistic instead of $\text{ICIR}\sqrt{T}$?
**Answer:** Because the daily 5-day forward Rank IC series $\{\text{IC}_t\}$ is computed over overlapping 5-day return windows, creating an $\text{MA}(h-1) = \text{MA}(4)$ autocorrelation structure. Naive i.i.d. standard errors $\sigma/\sqrt{T}$ underestimate the true long-run variance $\text{LRV} = \gamma_0 + 2\sum_{\ell=1}^{L}(1 - \frac{\ell}{L+1})\gamma_\ell$ and artificially inflate the $t$-stat by $\sim 1.5\times$–$2\times$. Applying the Bartlett-kernel Newey–West estimator with `max_lag = h - 1 = 4` yields a rigorous HAC $t$-stat of **6.90** for the Ensemble.

### Q3. Explain the Marchenko–Pastur bulk edge $\lambda_+ = \sigma^2(1 + \sqrt{q})^2$ and why you estimated $\sigma^2_{\text{bulk}}$ iteratively.
**Answer:** For an $N \times T$ matrix of i.i.d. zero-mean noise with variance $\sigma^2$ and aspect ratio $q = N/T \in (0, 1)$, the empirical spectral density of the correlation matrix converges almost surely to the Marchenko–Pastur law supported on $[\lambda_-, \lambda_+] = \sigma^2(1 \pm \sqrt{q})^2$. In equity markets, strong systematic modes (the market mode $\lambda_1 \approx 21$ and sector modes) absorb a large fraction of the total trace $N$, so the remaining noise bulk has effective variance $\sigma^2_{\text{bulk}} < 1$. Following Laloux–Cizeau–Potters–Bouchaud (1999), iteratively setting $\sigma^2_{\text{bulk}} = \text{mean}(\lambda_k \le \lambda_+)$ tightens the bulk edge from $(1+\sqrt{0.3175})^2 = 2.444$ down to $\lambda_+ = 1.584$, accurately recovering all 5 systematic modes while clipping the 75 noise modes to their constant average (preserving $\operatorname{tr}(\tilde{C}) = N$).

### Q4. How does Constant-Residual Eigenvalue Clipping compare to Ledoit–Wolf linear shrinkage?
**Answer:** Ledoit–Wolf shrinks *all* eigenvalues linearly toward the identity target: $\tilde{\lambda}_k = (1-\alpha)\lambda_k + \alpha \cdot 1$. That biases down genuine high-SNR systematic eigenvalues (the market and sector factors), causing risk under-estimation along true systematic risk axes. Constant-Residual RMT clipping leaves signal eigenvalues ($\lambda_k > \lambda_+$) completely unshrunk while flat-clipping only the noise bulk ($\lambda_k \le \lambda_+$). More advanced nonlinear shrinkage (Ledoit–Wolf 2012/2020 QuEST) applies an optimal Hilbert-transform shrinkage inside the bulk, which is a natural next upgrade.

### Q5. Why did your RMT covariance matrix cut Global Minimum-Variance OOS volatility from 13.28% to 12.16% even though it discarded information?
**Answer:** Because the discarded bulk eigenvectors are pure sampling noise whose smallest sample eigenvalues ($\lambda_{\min} \approx 0.13$) severely underestimate true out-of-sample variance. The GMV weights $w_{\text{GMV}} \propto \Sigma^{-1}\mathbf{1}$ scale inversely with $\lambda_k$, so raw sample covariance massively over-allocates to illusory near-zero-variance linear combinations that revert to average variance out-of-sample. Raising the noise floor via clipping cuts the condition number from 184.1 to 84.9 and eliminates those unstable bets.

### Q6. Explain the exact economic meaning of the $L_1$ vs. $L_2$ turnover penalties in your portfolio objective.
**Answer:** In $\max_w \hat{\alpha}^\top w - \frac{\gamma}{2} w^\top \tilde{\Sigma} w - \lambda_{\text{tc}}\|w - w_{t-1}\|_1 - \frac{\eta}{2}\|w - w_{t-1}\|_2^2$:
- The **$L_1$ term** $\lambda_{\text{tc}}|\Delta w_i|$ models proportional spread/commission costs (8 bps per dollar traded). Its non-differentiability at $\Delta w_i = 0$ induces a **Constantinides no-trade zone** via the soft-thresholding proximal operator $\mathcal{S}_{\lambda_{\text{tc}}/\rho}(\cdot)$: if marginal risk-adjusted alpha does not exceed the 8 bps hurdle, the optimizer holds $w_{t,i} = w_{t-1,i}$ exactly, suppressing noisy micro-rebalances.
- The **$L_2$ term** $\frac{\eta}{2}(\Delta w_i)^2$ models temporary/quadratic market impact (Almgren–Chriss linear price impact $\Delta P \propto \Delta w_i \implies \text{cost} \propto (\Delta w_i)^2$), smoothly slicing large position changes across multiple days rather than trading aggressively on one day.

### Q7. How did you solve the non-smooth constrained portfolio QP without CVXPY or MOSEK?
**Answer:** I implemented a 2-block **ADMM** solver splitting $u = w - w_{t-1}$ (handling the non-smooth $L_1$ term via exact 1-line soft-thresholding) and $v = w \in \mathcal{C}$ (handling hard constraints via exact Euclidean projection). The $w$-update solves $(H + 2\rho I)w = \text{rhs}$ using a single pre-factored $80 \times 80$ Cholesky decomposition per day. For the $v$-projection onto $\mathcal{C} = \{\mathbf{1}^\top v = 0, \|v\|_1 \le 2.0, |v_i| \le 0.05\}$, KKT stationarity gives the exact closed-form characterization $v_i(\mu, \tau) = \operatorname{clip}(\mathcal{S}_\tau(z_i - \mu), -0.05, 0.05)$, which is piecewise-linear and monotone in $(\mu, \tau)$ and converges to $10^{-11}$ feasibility in ~5 safeguarded Newton–bisection steps.

### Q8. Why did Depth-2 Shallow GBDT outperform linear SVD Ridge on Net Sharpe (2.67 vs. 1.57), and why did you restrict tree depth to 2?
**Answer:** In low-SNR daily equity cross-sections ($R^2 \approx 0.26\%$), deep trees (depth 6–8) partition $N \times T$ samples into tiny leaves that fit idiosyncratic noise and suffer high variance. Restricting depth to **2** bounds interaction order to **pairwise** splits while keeping strong L2 leaf shrinkage ($\lambda_{\text{leaf}} = 80$, `min_leaf = 100`). Linear Ridge cannot represent orthogonal multiplicative interactions like Campbell–Grossman–Wang volume-conditioned reversal ($z_{\text{rev5}} \cdot \tanh(1.5 z_{\text{liq}})$) or Daniel–Moskowitz volatility-conditioned momentum ($z_{\text{mom}} \cdot (-\tanh(1.5 z_{\text{vol}}))$), because their linear covariance with the main effects is near zero. Depth-2 trees split on liquidity/vol at the root and reversal/momentum at the children, directly extracting that non-linear alpha.

### Q9. Why does the IC-Weighted Ensemble achieve the highest 5-day Rank IC (0.0547) and HAC $t$-stat (6.90), yet have lower Net Sharpe (2.04) than standalone GBDT (2.67)?
**Answer:** That is a subtle and important real-world quant distinction! First, `ICWeightedEnsemble` weights Ridge and GBDT by their lagged **5-day** cross-sectional Rank IC (nearly 50/50 since Ridge IC = 0.0512 and GBDT IC = 0.0534), which maximizes 5-day rank correlation across the full cross-section (IC = 0.0547, ICIR = 0.44). Second, the portfolio trades **daily** (`next_day_returns`) with an optimizer that concentrates risk into extreme tails (top/bottom predicted alphas): GBDT's non-linear capitulation-reversal interaction has sharper **1-day** and **tail** monotonicity than linear Ridge, giving higher realized daily Sharpe and lower drawdown (-5.3% vs -12.7%), at the cost of higher annual turnover (14.2x vs 11.6x). Combining by risk-adjusted net Sharpe or 1-day-to-5-day multi-horizon ICIR is a great follow-up research hypothesis to discuss!

### Q10. Walk through the Bailey–López de Prado Deflated Sharpe Ratio (DSR) formula and what 94.9% actually means.
**Answer:** Given $M$ tried model/portfolio specifications with daily Sharpe variance $V[\widehat{\text{SR}}_k]$, Extreme Value Theory bounds the expected maximum spurious Sharpe under $H_0$ as $\text{SR}_0 = \sqrt{V}\left[(1-\gamma_{\text{EM}})\Phi^{-1}(1-\frac{1}{M}) + \gamma_{\text{EM}}\Phi^{-1}(1-\frac{1}{Me})\right]$. Accounting for sample skewness $\hat{\gamma}_3$ and Pearson kurtosis $\hat{\gamma}_4$, the non-normal Sharpe standard error is $\sqrt{\frac{1 - \hat{\gamma}_3 \widehat{\text{SR}} + \frac{\hat{\gamma}_4 - 1}{4}\widehat{\text{SR}}^2}{T-1}}$. Then $\text{DSR} = \Phi\left(\frac{(\widehat{\text{SR}} - \text{SR}_0)\sqrt{T-1}}{\sqrt{1 - \hat{\gamma}_3\widehat{\text{SR}} + \frac{\hat{\gamma}_4-1}{4}\widehat{\text{SR}}^2}}\right) = 0.949$. It means there is a **94.9% probability** that our observed 2.04 Net Sharpe reflects true skill above the false-discovery hurdle across our 12 tested configurations.

### Q11. How did you translate dimensionless alpha z-scores into expected return units for the optimizer?
**Answer:** Via **Grinold's Fundamental Law of Active Management**: $\hat{\alpha}_{t,i} = \text{IC}_{\text{scale}} \cdot \sigma_{t,i} \cdot z_{t,i}$, where $\sigma_{t,i}$ is the point-in-time 21d EWMA daily volatility and $z_{t,i}$ is the cross-sectionally standardized alpha score. Scaling by $\sigma_{t,i}$ puts $\hat{\alpha}_t$ in **exact daily return units** (~5–15 bps/day), making it dimensionally consistent with daily variance $\tilde{\Sigma}_t$, linear cost $\lambda_{\text{tc}} = 8 \times 10^{-4}$, and quadratic impact $\eta$.

### Q12. Is dollar neutrality ($\sum w_i = 0$) sufficient to make this portfolio market-neutral? What would you add in production?
**Answer:** No! Dollar neutrality only guarantees zero net exposure when all stocks have $\beta_i = 1$. If the long book holds high-beta stocks ($\bar{\beta}_L = 1.3$) and the short book holds low-beta utilities ($\bar{\beta}_S = 0.7$), the portfolio carries a hidden net market beta of $+0.6$—creating severe factor drawdowns during market crashes (which partly explains the 2022 drawdown in the tearsheet!). In production, I would replace $\mathbf{1}^\top w = 0$ with multi-factor neutrality constraints $B_t^\top w = 0$ (zero exposure to market $\beta$, sector dummies, size, and momentum/volatility style factors from a Barra-style risk model), which drops directly into the ADMM linear equality block.
