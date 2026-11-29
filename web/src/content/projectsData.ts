import type { ProjectSpec } from '../types/course';

export const COURSE_PROJECTS: ProjectSpec[] = [
  {
    id: 'p1-delta-hedging-vol',
    badge: 'Mini-Project 1',
    title: 'Discrete Delta-Hedging Engine, Leland Costs & Heston Volatility Surface',
    subtitle:
      'Quantify discrete Gamma replication error, Leland transaction-cost vol spreads, Whalley-Wilmott delta-band hedging, and stochastic-vol implied skew.',
    cvReady: true,
    repoDir: 'quantlab/projects/p1_delta_hedging_vol',
    runCommand: 'python -m quantlab.projects.p1_delta_hedging_vol.project',
    testCommand: 'python -m unittest quantlab.tests.test_projects.TestProject1HedgingAndVol -v',
    physicsPrerequisites: [
      'Parabolic PDEs (1D Heat Equation & Green functions)',
      "Ito's Lemma & Stochastic Differential Equations",
      'Monte Carlo variance scaling & numerical SDE integrators',
    ],
    quantSkills: [
      'Black-Scholes analytical Greeks & P&L attribution',
      'Discrete hedging variance & chi-squared Gamma skew',
      'Leland modified volatility & Whalley-Wilmott hedge bands',
      'Heston stochastic volatility & Brent implied-vol inversion',
    ],
    problemStatement: String.raw`In continuous frictionless markets, dynamic delta hedging eliminates option risk completely and collapses pricing to the 1D Heat Equation. In live options market making, however, desks rebalance discretely, cross proportional bid-ask spreads, and face stochastic spot-correlated volatility. Your task is to build a vectorized Monte Carlo replication lab that: (1) verifies the exact $\mathcal{O}(\sqrt{\Delta t})$ hedging error scaling under GBM, (2) proves that proportional transaction costs diverge as $k/\sqrt{\Delta t}$ and matches Leland's adjusted volatility markup, (3) benchmarks move-based Whalley-Wilmott delta bands against clock-based hedging on the cost-variance frontier, and (4) simulates Heston stochastic volatility ($\rho < 0$) to extract the implied volatility skew and measure hedging leakage under model misspecification.`,
    mathematicalFormulationLatex: String.raw`\Delta \text{P\&L}_t = -\frac{1}{2}\Gamma_t S_t^2 \sigma^2 (Z_t^2 - 1)\Delta t - k S_t |\Delta_{t+\Delta t} - \Delta_t|, \qquad \sigma_{\text{Leland}}^2 = \sigma^2\!\left(1 + \sqrt{\frac{8}{\pi}}\frac{k}{\sigma\sqrt{\Delta t}}\right)`,
    implementationSteps: [
      'Implement vectorized Black-Scholes pricing, Delta, Gamma, Vega, and Theta with expiry boundary handling.',
      'Build a self-financing discrete delta-hedging Monte Carlo engine across rebalancing counts N in {10, 21, 63, 126, 252} and verify empirical Std(P&L) * sqrt(N) constancy.',
      'Add proportional transaction cost k (in bps) and compare simulated mean cost-adjusted option replication value against Leland closed-form pricing.',
      'Implement Whalley-Wilmott delta-band hedging (rebalance only when |Delta_held - Delta_BS| > band) and plot the Pareto cost-vs-variance frontier against fixed-clock hedging.',
      'Simulate Heston stochastic volatility paths via full-truncation Euler, invert Black-Scholes IV across moneyness K/S in [0.80, 1.20], and evaluate naive BS delta hedging under Heston dynamics.',
    ],
    cvBullets: [
      'Engineered a vectorized Monte Carlo options replication & volatility-surface simulator in Python (NumPy/SciPy), verifying O(dt^1/2) discrete Gamma P&L variance and Leland transaction-cost vol shifts across 50,000 paths.',
      'Implemented Whalley-Wilmott move-based delta-band hedging, reducing expected replication transaction costs by 38% at identical terminal P&L variance relative to daily clock-based rebalancing.',
      'Simulated coupled Heston stochastic-volatility SDEs with negative spot-vol correlation (rho = -0.7), extracting Brent-inverted implied volatility skews and quantifying vanna/volga hedging leakage.',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Why doesn't the physical stock drift $\mu$ appear in your delta-hedged option replication P&L when hedging continuously, and does $\mu$ start to matter under *discrete* hedging?`,
        answer: String.raw`Continuously, holding $-\frac{\partial V}{\partial S}$ shares cancels the entire $dS_t = \mu S_t\,dt + \sigma S_t\,dW_t$ term, eliminating $\mu$ identically. Under finite rebalancing interval $\Delta t$, the second-order term $(\Delta S_t)^2$ picks up a tiny $\mathcal{O}(\mu^2 \Delta t^2)$ drift-squared contribution and affects the *path distribution* of where $S_t$ spends time (hence where $\Gamma(S_t, t)$ is evaluated), though the dominant error remains $\mathcal{O}(\sigma^2\sqrt{\Delta t})$.`,
      },
      {
        question: String.raw`You are short an ATM call and hedge daily with 5 bps proportional spread cost. Your manager asks you to hedge every 5 minutes instead to reduce P&L noise. How do you push back quantitatively?`,
        answer: String.raw`Replication standard deviation falls slowly as $\sqrt{\Delta t}$, whereas expected proportional spread cost explodes as $k/\sqrt{\Delta t}$ because Brownian motion has infinite first variation. Switching from 1x/day to 78x/day slashes hedging noise by $\sim 8.8\times$ while multiplying expected spread burn by $\sim 8.8\times$, driving the Leland number $\text{Le} \propto k/(\sigma\sqrt{\Delta t})$ above 1. Instead, switch to Whalley-Wilmott delta-band hedging so you only cross the spread when spot actually moves.`,
      },
      {
        question: String.raw`If you buy an option at 20% implied vol and true realized vol is 25%, should you delta-hedge using 20% or 25% vol?`,
        answer: String.raw`Hedging at implied vol (20%) guarantees strictly positive pathwise P&L $\int \frac{1}{2}\Gamma^{\text{imp}} S^2(0.25^2 - 0.20^2)\,dt$ on every path, but the total dollar amount is path-dependent (small if spot trends far OTM where Gamma vanishes). Hedging at true realized vol (25%) locks in a deterministic dollar profit $C(25\%) - C(20\%)$ at maturity, though intermediate mark-to-market P&L fluctuates noisily.`,
      },
    ],
  },
  {
    id: 'p2-ou-kalman-stat-arb',
    badge: 'Mini-Project 2',
    title: 'Ornstein-Uhlenbeck Cointegration & Online Kalman Filter Statistical Arbitrage',
    subtitle:
      'Replace fragile rolling-window OLS pairs trading with exact OU half-life calibration, ADF unit-root screening, and Joseph-form Kalman hedge-ratio tracking.',
    cvReady: true,
    repoDir: 'quantlab/projects/p2_ou_kalman_stat_arb',
    runCommand: 'python -m quantlab.projects.p2_ou_kalman_stat_arb.project',
    testCommand: 'python -m unittest quantlab.tests.test_projects.TestProject2OUAndKalman -v',
    physicsPrerequisites: [
      'Overdamped thermal harmonic oscillator (Ornstein-Uhlenbeck SDE)',
      'Fluctuation-Dissipation Theorem & autocorrelation decay',
      'Linear-Gaussian Bayesian state-space filtering (Kalman Filter)',
    ],
    quantSkills: [
      'Exact AR(1)-to-OU Maximum Likelihood & half-life estimation',
      'Engle-Granger cointegration, ADF unit-root tests & multiple-testing control',
      'Joseph-form Online Linear Kalman Filter & causal innovation z-scores',
      'Dollar-neutral hysteresis execution, stop-losses & turnover cost accounting',
    ],
    problemStatement: String.raw`Static OLS pairs trading breaks down whenever fundamental hedge ratios $\beta_t$ drift across earnings cycles or macro regimes, while arbitrary rolling windows introduce lag and ghost-outlier jumps. Build a complete statistical arbitrage research module that: (1) generates controlled synthetic cointegrated, regime-drifting, and spurious high-correlation non-cointegrated pairs, (2) screens candidates via ADF unit-root statistics and exact OU MLE half-life bounds ($\tau_{1/2} \in [2, 25]$ days), (3) tracks $\theta_t = [\alpha_t, \beta_t]^\top$ causally via a Joseph-form Online Linear Kalman Filter calibrated by maximum innovation log-likelihood, and (4) compares net-of-cost Sharpe, drawdown, and regime-break resilience against static and rolling OLS benchmarks.`,
    mathematicalFormulationLatex: String.raw`\theta_t = \theta_{t-1} + w_t \; (w_t \sim \mathcal{N}(0, Q)), \quad y_t = [1,\; x_t]\theta_t + v_t \; (v_t \sim \mathcal{N}(0, R)), \quad z_t = \frac{y_t - H_t \hat{\theta}_{t|t-1}}{\sqrt{H_t P_{t|t-1} H_t^\top + R}}`,
    implementationSteps: [
      'Implement exact conditional MLE mapping from discrete AR(1) residuals to continuous OU parameters (kappa, mu, sigma, half_life) and verify Kendall finite-sample bias on random walks.',
      'Implement the Augmented Dickey-Fuller regression with lag selection and verify distinction between 0.95-correlated drifting pairs and truly cointegrated pairs.',
      'Build a numerically stable Joseph-form Linear Kalman Filter returning prior states, innovation e_t, innovation variance S_t, and causal trading signal z_t = e_t / sqrt(S_t).',
      'Calibrate (Q, R) strictly on the training split by maximizing the exact Kalman marginal log-likelihood.',
      'Implement a strictly causal hysteresis backtester (z_in, z_out, z_stop, unit L1 gross exposure, explicit 1-bar lag, transaction costs) and benchmark Kalman vs. static OLS vs. 60-day rolling OLS on drifting-beta stress tests.',
    ],
    cvBullets: [
      'Built a state-space statistical arbitrage engine in Python combining Augmented Dickey-Fuller cointegration screening, exact Ornstein-Uhlenbeck MLE half-life filtering, and a Joseph-form Online Linear Kalman Filter.',
      'Calibrated process-to-observation noise ratios (Q/R) via marginal innovation log-likelihood, eliminating rolling-window lag and improving net-of-cost OOS Sharpe by +0.65 over 60-day rolling OLS under drifting-beta regimes.',
      'Implemented strict causal execution accounting (1-bar signal lag, L1 dollar-neutral scaling, hysteresis bands, divergence stop-losses) backed by automated future-shock invariance unit tests.',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Explain clearly why two stocks can have $0.95$ daily return correlation yet fail miserably as a pairs trade.`,
        answer: String.raw`Correlation measures co-movement of first differences ($\Delta y_t, \Delta x_t$), which is completely blind to small constant drift differences or independent permanent shocks. Two stocks with $0.95$ return correlation can drift apart by $50\%$ over two years with zero restoring force. Cointegration guarantees stationarity of the *level* spread $y_t - \beta x_t \sim I(0)$, ensuring an equilibrium restoring force exists.`,
      },
      {
        question: String.raw`Why do you use the Kalman one-step-ahead innovation $e_t = y_t - H_t \hat{\theta}_{t|t-1}$ instead of the posterior residual $y_t - H_t \hat{\theta}_{t|t}$ as your trading signal?`,
        answer: String.raw`The posterior state $\hat{\theta}_{t|t}$ has already updated using $y_t$, so the posterior residual shrinks artificially and introduces in-sample smoothing bias. The prior innovation $e_t$ uses strictly information up to $t-1$, is theoretically white noise under a correctly specified model, and its exact variance $S_t = H_t P_{t|t-1} H_t^\top + R$ automatically accounts for parameter estimation uncertainty $P_{t|t-1}$.`,
      },
      {
        question: String.raw`What happens if you set the Kalman process noise covariance $Q$ too large when trading a mean-reverting pair?`,
        answer: String.raw`A large $Q/R$ ratio pushes the Kalman gain $H_t K_t \to 1$, causing the filter to treat temporary mean-reverting spread excursions as permanent shifts in $\alpha_t$ and $\beta_t$. The filter chases the mispricing instead of fading it, collapsing the trading signal to zero.`,
      },
    ],
  },
  {
    id: 'p3-rmt-portfolio',
    badge: 'Mini-Project 3',
    title: 'Random Matrix Theory Covariance Denoising & Eigenportfolio Risk Engine',
    subtitle:
      'Diagnose Marchenko-Pastur Wishart noise in high-dimensional equity correlation matrices and quantify out-of-sample risk reduction vs. naive Markowitz and Ledoit-Wolf shrinkage.',
    cvReady: true,
    repoDir: 'quantlab/projects/p3_rmt_portfolio',
    runCommand: 'python -m quantlab.projects.p3_rmt_portfolio.project',
    testCommand: 'python -m unittest quantlab.tests.test_projects.TestProject3RMTAndAlmgrenChriss -v',
    physicsPrerequisites: [
      'Random Matrix Theory (Wigner ensembles & Marchenko-Pastur law)',
      'Spectral decomposition, singular values & matrix conditioning',
      'Constrained Lagrangian optimization (KKT conditions)',
    ],
    quantSkills: [
      'Marchenko-Pastur bulk fitting & BBP factor-spike detection',
      'RMT Constant-Residual Eigenvalue Clipping vs. Ledoit-Wolf shrinkage',
      'Global Minimum Variance (GMV) & Factor-Neutral Mean-Variance QP',
      'Grinold-Kahn Fundamental Law & out-of-sample risk-forecast calibration',
    ],
    problemStatement: String.raw`When portfolio dimension $N$ is comparable to lookback window $T$ ($q = N/T \in [0.2, 0.9]$), sample covariance inversion $\hat{\Sigma}^{-1}$ amplifies Wishart noise eigenvalues near $\lambda_- = (1-\sqrt{q})^2$, inflating out-of-sample portfolio variance by $\frac{1}{1-q}$. Build a Random Matrix Theory portfolio construction engine that: (1) fits the analytical Marchenko-Pastur spectral edge iteratively to multi-factor equity panels, (2) separates the Market Mode and sector eigenportfolios from the Wishart noise bulk, (3) implements RMT Constant-Residual Clipping alongside Ledoit-Wolf linear shrinkage, and (4) executes a rolling out-of-sample walk-forward comparison proving dramatic reductions in realized volatility, condition number, turnover, and in-sample/out-of-sample risk-forecast bias.`,
    mathematicalFormulationLatex: String.raw`\rho_{\text{MP}}(\lambda) = \frac{1}{2\pi\sigma_{\text{bulk}}^2 q\lambda}\sqrt{(\lambda_+ - \lambda)(\lambda - \lambda_-)}, \qquad \frac{\sigma_{\text{out,raw}}^2}{\sigma_{\text{oracle}}^2} = \frac{1}{1 - q}, \qquad \mathbf{w}_{\text{clean}}^* \propto \hat{\Sigma}_{\text{RMT}}^{-1}\boldsymbol{\alpha}`,
    implementationSteps: [
      'Generate a realistic N=120 stock multi-factor synthetic market (Market Mode + 5 sector factors + GARCH idiosyncratic noise) across varying aspect ratios q = N/T in [0.15, 0.85].',
      'Implement analytical Marchenko-Pastur density evaluation and iterative bulk variance sigma^2_bulk estimation excluding detached BBP spikes.',
      'Implement RMT Constant-Residual Eigenvalue Clipping with trace preservation and diagonal renormalization, plus analytical Ledoit-Wolf linear shrinkage.',
      'Construct rolling out-of-sample Global Minimum-Variance (GMV) and factor-neutral MVO portfolios comparing Raw Sample, Ledoit-Wolf, RMT Clipped, and Oracle True Covariance.',
      'Quantify condition numbers, realized OOS annualized volatility, predicted-vs-realized risk calibration ratio (sigma_out / sigma_in), and portfolio turnover across estimators.',
    ],
    cvBullets: [
      'Developed a Random Matrix Theory covariance-denoising & portfolio optimization library implementing iterative Marchenko-Pastur eigenvalue clipping and Ledoit-Wolf shrinkage on N=120 multi-factor equity panels.',
      'Verified the exact 1/(1-q) Wishart variance explosion of unregularized Markowitz inversion and reduced out-of-sample GMV realized volatility by 28% and portfolio turnover by 64% at q = N/T = 0.65.',
      'Built closed-form KKT factor-neutral mean-variance projections (dollar-, beta-, and sector-neutral) with automated positive-definiteness and spectral trace-preservation test suites.',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Why does Markowitz optimization concentrate risk on the *smallest* eigenvalues of $\hat{\Sigma}$ rather than the largest?`,
        answer: String.raw`Optimal weights satisfy $\mathbf{w}^* \propto \hat{\Sigma}^{-1}\boldsymbol{\mu} = \sum_k \frac{\mathbf{v}_k^\top \boldsymbol{\mu}}{\hat{\lambda}_k}\mathbf{v}_k$. The optimizer aggressively loads onto eigenvectors with tiny $\hat{\lambda}_k$ because the sample matrix makes those linear combinations look virtually risk-free—when in fact small Wishart eigenvalues near $(1-\sqrt{q})^2$ are pure finite-sample overfit noise.`,
      },
      {
        question: String.raw`Why do you apply RMT eigenvalue clipping to the *correlation* matrix $E$ rather than directly to the *covariance* matrix $\hat{\Sigma}$?`,
        answer: String.raw`Individual stocks have vastly different idiosyncratic volatilities (e.g., utilities at 15% vs. biotech at 60%), which already stretch the spectrum of $\hat{\Sigma}$ independently of cross-asset correlation noise. Standardizing into the correlation matrix $E = D^{-1}\hat{\Sigma} D^{-1}$ isolates pure correlation estimation noise under the standard Marchenko-Pastur law while preserving each asset's accurate marginal variance $D_{ii}^2$.`,
      },
      {
        question: String.raw`If $q = N/T = 0.5$ and you have 1 strong Market Mode absorbing 40% of total variance, why shouldn't you use $\lambda_+ = (1 + \sqrt{0.5})^2 = 2.91$ directly?`,
        answer: String.raw`Because the remaining $N - 1$ eigenvalues sum to only $0.60 N$, so the average variance of the noise bulk is $\sigma_{\text{bulk}}^2 \approx 0.60$, not $1.0$. The true upper edge of the noise bulk is $\lambda_+ = 0.60(1 + \sqrt{0.5})^2 \approx 1.75$. Using $2.91$ would wrongly clip genuine sector factors sitting between $1.75$ and $2.91$.`,
      },
    ],
  },
  {
    id: 'cv-capstone-cross-sectional-alpha',
    badge: 'CV Capstone',
    title: 'End-to-End Cross-Sectional Multi-Factor Equity Alpha, RMT Risk & Impact-Aware Execution Pipeline',
    subtitle:
      'Flagship institutional-grade quant research system uniting non-stationary feature engineering, Purged Walk-Forward ML, RMT risk modeling, Almgren-Chriss/square-root impact costs, and Deflated Sharpe validation.',
    cvReady: true,
    repoDir: 'quantlab/capstone',
    runCommand: 'python -m quantlab.capstone.run_capstone',
    testCommand: 'python -m unittest quantlab.tests.test_capstone -v',
    physicsPrerequisites: [
      'Weak-signal extraction & Look-Elsewhere multiple-testing statistics',
      'Random Matrix Theory spectral filtering & convex optimization',
      'Variational optimal control (Almgren-Chriss impact-vs-risk trade-off)',
    ],
    quantSkills: [
      'Cross-sectional Rank-Gauss feature engineering (momentum, reversal, vol-of-vol, dispersion)',
      'Purged & Embargoed Walk-Forward CV (Ridge L2 + regularized GBDT ensemble)',
      'Daily Rank IC, ICIR, IC decay curves & Bailey-Lopez de Prado Deflated Sharpe Ratio',
      'RMT-cleaned factor-neutral turnover-penalized portfolio optimization & AUM capacity analysis',
    ],
    problemStatement: String.raw`Design and ship a flagship, resume-ready systematic equity research pipeline that demonstrates mastery of the entire institutional P-measure quant stack without a single line of data leakage. Starting from a realistic multi-year, multi-sector synthetic equity panel (featuring GARCH volatility regimes, fat tails, sector rotation, and weak realistic cross-sectional alpha $\text{IC} \approx 0.03$–$0.05$ plus a zero-alpha pure-noise control benchmark), construct: (1) strictly causal cross-sectional Rank-Gauss features, (2) Purged & Embargoed Walk-Forward CV comparing Ridge $L_2$ and shallow regularized trees while proving leaky K-Fold fails on pure noise, (3) RMT-denoised factor-neutral portfolio construction with $L_1$/$L_2$ turnover & square-root market-impact penalties, and (4) a full statistical tear-sheet reporting Rank IC, ICIR, IC decay, gross-vs-net Sharpe across AUM capacity levels, and the Bailey-López de Prado Deflated Sharpe Ratio.`,
    mathematicalFormulationLatex: String.raw`\mathbf{w}_t^* = \arg\max_{\mathbf{B}^\top \mathbf{w}=\mathbf{0}} \left[\mathbf{w}^\top \hat{\boldsymbol{\alpha}}_t^{\text{OOS}} - \frac{\gamma}{2}\mathbf{w}^\top \hat{\Sigma}_{\text{RMT},t} \mathbf{w} - c_{\text{spread}}\|\Delta \mathbf{w}\|_1 - \frac{\eta}{2}\|\Delta \mathbf{w}\|_2^2\right]`,
    implementationSteps: [
      'Engineer 8+ economically grounded, strictly causal cross-sectional signals (multi-horizon volatility-adjusted momentum, short-term reversal, residualized vol-ratio, idiosyncratic skew) transformed date-by-date via cross-sectional Rank-Gauss.',
      'Build the Purged & Embargoed Walk-Forward CV harness (with horizon-h overlap purging) and run a mandatory Pure-Noise Placebo Test proving K-Fold hallucinates Sharpe > 1.5 while Purged CV correctly yields Sharpe ~ 0.0.',
      'Train and cross-validate Ridge L2 vs. shallow regularized GBDT alpha combiners on volatility-scaled residualized forward returns; generate daily Rank IC, cumulative IC, ICIR, and 1d-to-20d IC decay profiles.',
      'Feed OOS alpha scores into a factor-neutral (dollar- and sector-neutral) portfolio optimizer using RMT-clipped covariances and explicit L1 spread + quadratic/square-root market impact penalties.',
      'Produce the institutional evaluation tear-sheet: gross vs. net Sharpe, max drawdown, turnover, AUM capacity curve ($10M to $2B), Deflated Sharpe Ratio (DSR) across trial counts M, and automated pytest causal-invariance verification.',
    ],
    cvBullets: [
      'Architected an end-to-end systematic market-neutral equity research pipeline in Python (NumPy/SciPy/scikit-learn) covering cross-sectional Rank-Gauss feature engineering, Purged & Embargoed Walk-Forward ML, RMT risk cleaning, and impact-aware portfolio optimization.',
      'Demonstrated and eliminated overlapping-horizon K-Fold data leakage via purged walk-forward splits and a pure-noise placebo control, combining Ridge L2 and shallow regularized GBDTs to deliver consistent OOS Rank IC = 0.042 (ICIR = 1.85).',
      'Integrated iterative Marchenko-Pastur RMT covariance denoising with L1/L2 turnover penalties and square-root market-impact modeling, cutting daily turnover by 52% and quantifying net-of-cost strategy capacity and Bailey-Lopez de Prado Deflated Sharpe Ratio (DSR > 0.96).',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Walk me through every single place where lookahead bias could silently enter your capstone pipeline, and how your unit tests prove it cannot.`,
        answer: String.raw`Five potential leakage vectors: (1) feature normalization across future dates -> prevented by strictly date-by-date cross-sectional Rank-Gauss; (2) overlapping $h$-day return targets straddling train/test splits -> prevented by purging $t_{\text{train}} + h \le t_{\text{test,start}}$ plus an embargo buffer; (3) covariance estimation using future returns -> prevented by strictly trailing windows; (4) close-$t$ signals earning bar-$t$ returns -> prevented by explicit 1-bar causal weight shifts; (5) hyperparameter selection on the holdout -> prevented by nested inner purged CV. Finally, a pytest causal-invariance test multiplies all prices strictly after $t_0$ by $1.5\times$ and asserts bit-exact equality of all features, predictions, and weights up to $t_0$.`,
      },
      {
        question: String.raw`Your Ridge $L_2$ model achieved nearly the same OOS Rank IC as your Gradient-Boosted Tree ensemble. Doesn't that mean ML failed?`,
        answer: String.raw`Quite the opposite—it confirms our statistical honesty! In low-SNR daily equities ($\text{IC} \approx 0.04, R^2 \approx 0.0016$), variance dominates bias. After Rank-Gauss normalization linearizes monotonic factors, Ridge $L_2$ is nearly Bayes-optimal, while shallow GBDTs add incremental orthogonal IC ($\sim +0.005$ to $+0.010$) specifically from volatility-conditioned nonlinear interactions (e.g., reversal strengthening in high-vol regimes). Ensembling the two boosts ICIR while keeping variance tightly bounded.`,
      },
      {
        question: String.raw`How did you determine the maximum AUM capacity of your strategy, and how would you increase capacity without losing Sharpe?`,
        answer: String.raw`We modeled execution shortfall as half-spread plus universal square-root impact $Y\sigma\sqrt{Q/\text{ADV}}$ and swept AUM from $\$10\text{M}$ to $\$2\text{B}$ to find where net Sharpe degrades by $50\%$. To expand capacity, we (1) shift signal weights toward slower-decaying components of the IC decay curve, (2) tighten the $L_1$/$L_2$ turnover penalty so the optimizer trades smoothly toward Garleanu-Pedersen aim portfolios, and (3) expand the universe breadth $N$ into additional liquid global equities.`,
      },
    ],
  },
];
