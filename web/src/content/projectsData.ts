import type { ProjectSpec } from '../types/course';

export const COURSE_PROJECTS: ProjectSpec[] = [
  {
    id: 'p1-delta-hedging-vol',
    badge: 'Mini-Project 1',
    title: 'Discrete Delta-Hedging Engine, Leland Costs & Heston Volatility Surface',
    subtitle:
      'Quantify discrete Gamma replication variance, Leland transaction-cost vol adjustments, empirical stylized facts, and Fourier-inverted Heston implied skew.',
    cvReady: true,
    repoDir: 'quantlab/projects/p1_delta_hedging_vol',
    runCommand: 'python -m quantlab.projects.p1_delta_hedging_vol.project',
    testCommand: 'python -m unittest quantlab.tests.test_projects.TestProject1HedgingAndVol -v',
    physicsPrerequisites: [
      'Parabolic PDEs (1D Heat Equation & Green functions)',
      "Ito's Lemma & Stochastic Differential Equations",
      'Monte Carlo variance scaling & Fourier characteristic functions',
    ],
    quantSkills: [
      'Black-Scholes analytical Greeks & put-call parity checks',
      'Discrete hedging O(dt) variance & chi-squared Gamma skew',
      'Leland modified volatility under proportional spread costs',
      'Heston Fourier pricing & Brent implied-vol inversion',
    ],
    problemStatement: String.raw`In continuous frictionless markets, dynamic delta hedging eliminates option risk completely and collapses pricing to the 1D Heat Equation. In live options market making, however, desks rebalance discretely, cross proportional bid-ask spreads, and face heavy-tailed, stochastic volatility. On controlled synthetic paths, your task is to build a vectorized replication and volatility lab that: (1) contrasts Gaussian GBM against heavy-tailed GARCH(1,1)-$t$ stylized facts, (2) computes analytical Black-Scholes Greeks (including deterministic $\sigma \le 0$ limits) and verifies exact put-call parity, (3) prices European calls under Heston stochastic volatility ($\rho = -0.70, \xi = 0.60$) via Fourier characteristic-function inversion and extracts the Brent-inverted implied volatility skew, and (4) runs discrete delta-hedging Monte Carlo ($2{,}000$ default paths) confirming $\mathcal{O}(\Delta t)$ P&L variance scaling ($\mathcal{O}(\sqrt{\Delta t})$ std) and Leland's adjusted volatility under $25\text{ bps}$ one-way proportional transaction costs.`,
    mathematicalFormulationLatex: String.raw`\Delta \text{P\&L}_t^{\text{short}} = -\frac{1}{2}\Gamma_t S_t^2 \sigma^2 (Z_t^2 - 1)\Delta t - k S_t |\Delta_{t+\Delta t} - \Delta_t|, \qquad \sigma_{\text{Leland}}^2 = \sigma^2\!\left(1 + \sqrt{\frac{8}{\pi}}\frac{k}{\sigma\sqrt{\Delta t}}\right)`,
    implementationSteps: [
      'Compare synthetic Gaussian GBM vs. GARCH(1,1)-t stylized facts (N = 2,500 bars): excess kurtosis, Student-t tail exponent, return ACF, volatility clustering |r| ACF, and leverage correlation.',
      'Implement vectorized Black-Scholes pricing, Delta, Gamma, Vega, Theta, and Rho (with expiry and sigma <= 0 forward-intrinsic boundary handling) and verify put-call parity.',
      'Price Heston stochastic volatility calls across strikes K in [80, 120] via semi-analytical Fourier inversion and recover the implied volatility smile with Brent root-finding.',
      'Build a self-financing discrete delta-hedging Monte Carlo engine (2,000 default paths) over step counts N in {10, 25, 50, 100, 250} and verify log-log variance scaling d(log Var)/d(log dt) ~ 1.0.',
      'Introduce 25 bps one-way proportional transaction costs and benchmark naive Black-Scholes replication P&L against Leland modified volatility hedging.',
    ],
    cvBullets: [
      'Engineered a vectorized Monte Carlo options replication and volatility-surface lab in Python (NumPy/SciPy) on synthetic GBM and GARCH(1,1)-t paths (2,000 default MC paths; kurtosis 7.37 vs. 0.04 for GBM), verifying exact put-call parity and O(dt) discrete Gamma P&L variance (O(sqrt(dt)) std; empirical slope d(log Var)/d(log dt) = 0.998).',
      'Implemented Leland transaction-cost-adjusted volatility hedging under 25 bps one-way proportional spreads (N = 250 steps, synthetic GBM), raising hedging vol from 0.2000 to 0.2405 and cutting short-option mean replication shortfall from -1.54 to -0.29 (RMSE 1.64 to 0.46).',
      'Built semi-analytical Heston stochastic-volatility Fourier pricing (rho = -0.70, xi = 0.60) with Brent implied-volatility inversion across strikes K = 80 to 120, extracting a downward-sloping skew from 25.87% to 13.95%.',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Why doesn't the physical stock drift $\mu$ appear in your delta-hedged option replication P&L when hedging continuously, and does $\mu$ start to matter under *discrete* hedging?`,
        answer: String.raw`Continuously, holding $+\frac{\partial V}{\partial S}$ shares against a short option cancels the entire $dS_t = \mu S_t\,dt + \sigma S_t\,dW_t$ term, eliminating $\mu$ identically. Under finite rebalancing interval $\Delta t$, the second-order term $(\Delta S_t)^2$ picks up a tiny $\mathcal{O}(\mu^2 \Delta t^2)$ drift-squared contribution and affects the *path distribution* of where $S_t$ spends time (hence where $\Gamma(S_t, t)$ is evaluated), though the dominant terminal standard deviation remains $\mathcal{O}(\sigma^2\sqrt{\Delta t})$ (variance $\mathcal{O}(\Delta t)$).`,
      },
      {
        question: String.raw`You are short an ATM call and hedge daily with 5 bps one-way proportional spread cost. Your manager asks you to hedge every 5 minutes instead to reduce P&L noise. How do you push back quantitatively?`,
        answer: String.raw`Replication standard deviation falls slowly as $\sqrt{\Delta t}$, whereas expected proportional spread cost explodes as $k/\sqrt{\Delta t}$ because Brownian motion has infinite first variation. Switching from 1x/day to 78x/day slashes hedging noise by $\sim 8.8\times$ while multiplying expected spread burn by $\sim 8.8\times$: at $\sigma = 20\%$ ATM vol, the Leland number $\text{Le} = \sqrt{\frac{8}{\pi}}\frac{k}{\sigma\sqrt{\Delta t}}$ jumps from $0.063$ to $0.56$ (and exceeds $1$ for $\sigma \le 11.2\%$). To hedge with lower cost at equal variance, a natural production extension is move-based Whalley-Wilmott delta-band hedging so you only cross the spread when spot moves materially.`,
      },
      {
        question: String.raw`If you buy an option at 20% implied vol and true realized vol is 25%, should you delta-hedge using 20% or 25% vol?`,
        answer: String.raw`Hedging at implied vol (20%) guarantees strictly positive pathwise P&L $\int \frac{1}{2}\Gamma^{\text{imp}} S^2(0.25^2 - 0.20^2)\,dt$ on every path (for $r=0$), but the total dollar amount is path-dependent (small if spot trends far OTM where Gamma vanishes). Hedging at true realized vol (25%) locks in a deterministic dollar profit $C(25\%) - C(20\%)$ at maturity, though intermediate mark-to-market P&L fluctuates noisily.`,
      },
    ],
  },
  {
    id: 'p2-ou-kalman-stat-arb',
    badge: 'Mini-Project 2',
    title: 'Ornstein-Uhlenbeck Cointegration & Online Kalman Filter Statistical Arbitrage',
    subtitle:
      'Replace static OLS pairs trading with exact OU MLE half-life calibration, from-scratch ADF unit-root testing, and Joseph-form 2D Kalman hedge-ratio tracking.',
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
      'From-scratch ADF unit-root stationarity screening',
      'Joseph-form Online 2D Linear Kalman Filter & causal innovation z-scores',
      'Beta/spread-neutral execution, cooldown stop-losses & bid-ask cost accounting',
    ],
    problemStatement: String.raw`Static OLS pairs trading breaks down whenever fundamental hedge ratios $\beta_t$ drift across macro regimes. Build a complete statistical arbitrage research module evaluated on controlled **synthetic** stochastic processes that: (1) recovers Ornstein-Uhlenbeck parameters $(\kappa, \theta, \sigma, \tau_{1/2})$ via exact conditional MLE on a 6-year daily series, (2) distinguishes stationary OU spreads from log-GBM random walks using a from-scratch Augmented Dickey-Fuller unit-root test with lag selection, (3) tracks drifting $\theta_t = [\alpha_t, \beta_t]^\top$ causally via a Joseph-form Online 2D Linear Kalman Filter, and (4) evaluates strict out-of-sample (bars $[200:756]$ after a 200-bar training split) beta/spread-neutral (unit gross notional) net performance against static OLS under 5 bps bid-ask costs and a cooldown stop-loss ($z_{\text{stop}} = 4.5$).`,
    mathematicalFormulationLatex: String.raw`\theta_t = \theta_{t-1} + w_t \; (w_t \sim \mathcal{N}(0, Q)), \quad y_t = [1,\; x_t]\theta_t + v_t \; (v_t \sim \mathcal{N}(0, R)), \quad z_t = \frac{y_t - H_t \hat{\theta}_{t|t-1}}{\sqrt{H_t P_{t|t-1} H_t^\top + R}}`,
    implementationSteps: [
      'Implement exact conditional MLE mapping from discrete AR(1) observations to continuous OU parameters (kappa, theta, sigma, half-life) and validate recovery on a 6-year synthetic OU path.',
      'Implement a from-scratch Augmented Dickey-Fuller regression with lag selection and verify rejection of unit root on an OU spread vs. non-rejection on a log-GBM random walk.',
      'Build a numerically stable Joseph-form 2D Online Linear Kalman Filter returning prior states, innovation e_t, innovation variance S_t, and causal trading signal z_t = e_t / sqrt(S_t).',
      'Fit static OLS strictly on the warmup split [0:200] and benchmark out-of-sample dynamic beta_t tracking RMSE on bars [200:756] of a synthetic drifting-beta pair.',
      'Run a strictly causal beta/spread-neutral (unit gross notional) backtester (entry_z = 1.2, exit_z = 0.2, stop_z = 4.5 with post-stop cooldown, 1-bar signal lag, 5 bps bid-ask costs) on OOS bars [200:756].',
    ],
    cvBullets: [
      'Built a state-space statistical arbitrage engine in Python (NumPy/SciPy) combining exact Ornstein-Uhlenbeck MLE calibration (recovering kappa = 17.31 vs. true 15.00, half-life 10.09d vs. 11.64d on synthetic data), from-scratch ADF unit-root testing (-7.70 OU vs. -1.17 log-GBM), and a Joseph-form Online 2D Kalman Filter.',
      'Benchmarked strictly out-of-sample (bars 200 to 756) on a synthetic drifting-beta pair, cutting hedge-ratio tracking RMSE by 88.6% (0.7094 Static OLS to 0.0808 Kalman) and raising simulated net-of-cost Sharpe from 0.20 (3.90% total, -14.13% max DD) to 2.54 (64.75% total, -5.64% max DD) under 5 bps bid-ask costs.',
      'Implemented causal beta/spread-neutral (unit gross notional) execution accounting with 1-bar lag, hysteresis entry/exit bands (1.2 / 0.2), and a stop_z = 4.5 cooldown guard preventing immediate stop-loss whipsaw re-entry, verified by unittest regression checks.',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Explain clearly why two stocks can have $0.95$ daily return correlation yet fail miserably as a pairs trade.`,
        answer: String.raw`Correlation measures co-movement of first differences ($\Delta y_t, \Delta x_t$), which is completely blind to small constant drift differences or independent permanent shocks. Two stocks with $0.95$ return correlation can drift apart by $50\%$ over two years with zero restoring force. Cointegration guarantees stationarity of the *level* spread $y_t - \beta x_t \sim I(0)$, ensuring an equilibrium restoring force exists.`,
      },
      {
        question: String.raw`Why do you use the Kalman one-step-ahead innovation $e_t = y_t - H_t \hat{\theta}_{t|t-1}$ instead of the posterior residual $y_t - H_t \hat{\theta}_{t|t}$ as your trading signal?`,
        answer: String.raw`The posterior state $\hat{\theta}_{t|t}$ has already updated using $y_t$, so the posterior residual shrinks artificially and introduces in-sample smoothing bias. The prior innovation $e_t$ uses strictly information up to $t-1$, is white noise under the correctly specified i.i.d. observation model (while retaining mean-reverting serial correlation when a persistent spread mispricing is present), and its variance $S_t = H_t P_{t|t-1} H_t^\top + R$ automatically accounts for parameter estimation uncertainty $P_{t|t-1}$.`,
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
    title: 'RMT Covariance Denoising, Portfolio Optimization & Almgren-Chriss Execution',
    subtitle:
      'Clean Wishart correlation noise via Marchenko-Pastur clipping vs. Ledoit-Wolf shrinkage, optimize L1 turnover-penalized portfolios, and solve Almgren-Chriss liquidation.',
    cvReady: true,
    repoDir: 'quantlab/projects/p3_rmt_portfolio',
    runCommand: 'python -m quantlab.projects.p3_rmt_portfolio.project',
    testCommand: 'python -m unittest quantlab.tests.test_projects.TestProject3RMTAndAlmgrenChriss -v',
    physicsPrerequisites: [
      'Random Matrix Theory (Wigner ensembles & Marchenko-Pastur law)',
      'Spectral decomposition, singular values & matrix conditioning',
      'Euler-Lagrange variational mechanics & convex optimization',
    ],
    quantSkills: [
      'Marchenko-Pastur bulk fitting & Constant-Residual eigenvalue clipping',
      'Ledoit-Wolf linear shrinkage & out-of-sample GMV evaluation',
      'L1 turnover-penalized long-only Markowitz optimization',
      'Continuous-time Almgren-Chriss optimal execution & Monte Carlo verification',
    ],
    problemStatement: String.raw`When portfolio dimension $N$ is comparable to lookback window $T$ ($q = N/T$), raw sample covariance inversion $\hat{\Sigma}^{-1}$ amplifies Wishart noise eigenvalues near $\lambda_- = (1-\sqrt{q})^2$, inflating out-of-sample portfolio variance by $\frac{1}{1-q}$ asymptotically. Build a combined **risk-cleaning and execution lab** on a **synthetic** multi-factor equity panel ($N = 50$ assets, $T_{\text{is}} = 150$ in-sample days, $T_{\text{oos}} = 500$ out-of-sample days, $q = 0.333$, 4 true factors) that: (1) applies iterative Marchenko-Pastur Constant-Residual Eigenvalue Clipping with exact trace preservation and unit-diagonal renormalization, (2) compares unconstrained out-of-sample GMV volatility across Raw Sample, RMT Clipped, Ledoit-Wolf shrinkage, and Oracle True Covariance, (3) solves L1 turnover-penalized long-only Markowitz optimization from an equal-weight starting portfolio, and (4) computes the continuous-time Almgren-Chriss optimal liquidation frontier ($X = 100{,}000$ shares, $T = 1.0$ day) validated against 3,000-path Monte Carlo simulation.`,
    mathematicalFormulationLatex: String.raw`\rho_{\text{MP}}(\lambda) = \frac{1}{2\pi\sigma_{\text{bulk}}^2 q\lambda}\sqrt{(\lambda_+ - \lambda)(\lambda - \lambda_-)}, \qquad x^*(t) = X\,\frac{\sinh(\kappa(T-t))}{\sinh(\kappa T)}, \qquad \kappa = \sqrt{\frac{\lambda\sigma^2}{\eta}}`,
    implementationSteps: [
      'Generate a synthetic N = 50 asset, 4-factor return panel (T_is = 150 in-sample days, T_oos = 500 OOS days, q = 0.333) with known ground-truth oracle covariance matrix.',
      'Implement iterative Marchenko-Pastur bulk variance estimation and Constant-Residual Eigenvalue Clipping (preserving Tr(C) = N and unit diagonal), alongside Ledoit-Wolf linear shrinkage.',
      'Benchmark unconstrained Global Minimum-Variance (GMV) out-of-sample volatility, true volatility, gross leverage, and Sharpe across Sample, RMT Clipped, Ledoit-Wolf, and Oracle estimators.',
      'Solve L1 turnover-penalized long-only Markowitz optimization from an equal-weight starting book (comparing penalty 0.00 vs. 0.05) with objective rescaling and feasibility checks.',
      'Build the continuous-time Almgren-Chriss optimal liquidation frontier (X = 100,000 shares, T = 1.0 day, N = 50 steps) and verify expected implementation shortfall and std against 3,000 Monte Carlo paths.',
    ],
    cvBullets: [
      'Developed a Random Matrix Theory covariance-denoising and portfolio library in Python (NumPy/SciPy) implementing iterative Marchenko-Pastur Constant-Residual clipping and Ledoit-Wolf shrinkage on a synthetic N = 50, 4-factor panel (T_is = 150, q = 0.333), cutting correlation condition number from 152.1 to 34.0 (vs. 107.3 Ledoit-Wolf, shrinkage 0.064) with exact trace = 50 preservation.',
      'Evaluated unconstrained Global Minimum-Variance portfolios over 500 simulated OOS days, lowering realized volatility from 15.80% (Raw Sample, SR 0.26) to 14.53% (RMT Clipped, SR 0.47) and 15.24% (Ledoit-Wolf, SR 0.32) vs. 13.52% Oracle, and solved L1 turnover-penalized Markowitz reducing L1 turnover from 1.920 to 1.840.',
      'Implemented the continuous-time Almgren-Chriss optimal execution frontier (X = 100,000 shares, T = 1.0 day, lambda = 5e-6, N = 50 steps), matching analytical implementation shortfall (USD 27,573, std USD 49,340) against 3,000-path Monte Carlo (USD 27,705, std USD 48,345).',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Why does Markowitz optimization concentrate risk on the *smallest* eigenvalues of $\hat{\Sigma}$ rather than the largest?`,
        answer: String.raw`Optimal weights satisfy $\mathbf{w}^* \propto \hat{\Sigma}^{-1}\boldsymbol{\mu} = \sum_k \frac{\mathbf{v}_k^\top \boldsymbol{\mu}}{\hat{\lambda}_k}\mathbf{v}_k$. The optimizer aggressively loads onto eigenvectors with tiny $\hat{\lambda}_k$ because the sample matrix makes those linear combinations look virtually risk-free—when in fact small Wishart eigenvalues near $(1-\sqrt{q})^2$ are finite-sample overfit noise.`,
      },
      {
        question: String.raw`Why do you apply RMT eigenvalue clipping to the *correlation* matrix $E$ rather than directly to the *covariance* matrix $\hat{\Sigma}$?`,
        answer: String.raw`Individual stocks have vastly different idiosyncratic volatilities (e.g., utilities at 15% vs. biotech at 60%), which already stretch the spectrum of $\hat{\Sigma}$ independently of cross-asset correlation noise. Standardizing into the correlation matrix $E = D^{-1}\hat{\Sigma} D^{-1}$ isolates pure correlation estimation noise under the standard Marchenko-Pastur law while preserving each asset's accurate marginal variance $D_{ii}^2$.`,
      },
      {
        question: String.raw`If $q = N/T = 0.5$ and you have 1 strong Market Mode absorbing 40% of total variance, why shouldn't you use $\lambda_+ = (1 + \sqrt{0.5})^2 = 2.91$ directly?`,
        answer: String.raw`Because the remaining $N - 1$ eigenvalues sum to only $0.60 N$, so the average variance of the noise bulk is $\sigma_{\text{bulk}}^2 = \frac{0.60 N}{N - 1} \approx 0.60$, not $1.0$. The adjusted upper edge of the noise bulk is $\lambda_+ \approx 0.60(1 + \sqrt{0.5})^2 \approx 1.75$. Using $2.91$ would wrongly clip genuine sector factors sitting between $1.75$ and $2.91$.`,
      },
    ],
  },
  {
    id: 'cv-capstone-cross-sectional-alpha',
    badge: 'CV Capstone',
    title: 'End-to-End Cross-Sectional Multi-Factor Equity Alpha, RMT Risk & TC-Aware ADMM Pipeline',
    subtitle:
      'Flagship pure-NumPy quant research benchmark on a calibrated synthetic panel uniting Rank-Gauss features, Purged Walk-Forward ML, RMT risk denoising, ADMM linear+quadratic TC optimization, and Deflated Sharpe testing.',
    cvReady: true,
    repoDir: 'quantlab/capstone',
    runCommand: 'python -m quantlab.capstone.run_capstone',
    testCommand: 'python -m unittest quantlab.tests.test_capstone -v',
    physicsPrerequisites: [
      'Weak-signal extraction & Look-Elsewhere multiple-testing statistics',
      'Random Matrix Theory spectral filtering & convex optimization',
      'KKT duality, proximal splitting (ADMM) & quadratic impact costs',
    ],
    quantSkills: [
      'Cross-sectional Rank-Gauss feature engineering (10 strictly causal signals)',
      'Purged & Embargoed Walk-Forward CV (SVD Ridge L2 + Depth-2 GBDT ensemble)',
      'Daily Rank IC, NW/HH HAC t-stats, marginal IC decay & Deflated Sharpe Ratio',
      'Marchenko-Pastur RMT denoising & 2-block ADMM L1/L2 TC-aware optimization',
    ],
    problemStatement: String.raw`Design and ship a flagship, resume-ready systematic equity research pipeline in **pure NumPy/SciPy** (zero scikit-learn or CVXPY) demonstrating the full institutional P-measure quant stack without data leakage. Evaluated on a **calibrated synthetic 80-equity, 5-sector panel** ($T = 1{,}260$ simulated business days: 504 warmup + 756 strictly OOS days across 36 monthly folds, GARCH(1,1) vol clustering, Student-$t$ tails, true daily $R^2 = 0.26\%$, plus optional --stooq live loader), the pipeline builds: (1) 10 strictly causal cross-sectional Rank-Gauss features, (2) Purged & Embargoed Walk-Forward CV ($h = 5$d, $e = 5$d) comparing OLS, SVD Ridge (MSE inner CV), Depth-2 GBDT, and a lagged IC-Weighted Ensemble—plus a 10-trial pure white-noise placebo proof ($R^2 = 0$), (3) rolling 252-day Marchenko-Pastur RMT covariance cleaning + 21d EWMA vol scaling inside a **dollar-neutral** ($\mathbf{1}^\top \mathbf{w} = 0$, $\|\mathbf{w}\|_1 \le 2.0$, $|w_i| \le 5\%$) 2-block ADMM optimizer with 8.0 bps linear spread + quadratic market impact ($\eta = 0.004$), and (4) an automated 5-page PDF monograph and JSON tearsheet reporting Rank IC, daily ICIR, Newey-West ($L = 12$) / Hansen-Hodrick $\text{MA}(4)$ HAC $t$-stats, marginal 1-day vs. cumulative IC decay, portfolio ablation, breakeven linear cost, and frequentist Deflated Sharpe Ratio across $M = 7$ real trials.`,
    mathematicalFormulationLatex: String.raw`\mathbf{w}_t^* = \arg\max_{\substack{\mathbf{1}^\top \mathbf{w} = 0 \\ \|\mathbf{w}\|_1 \le 2.0,\; |w_i| \le 0.05}} \left[\mathbf{w}^\top \hat{\boldsymbol{\alpha}}_t^{\text{OOS}} - \frac{\gamma}{2}\mathbf{w}^\top \hat{\Sigma}_{\text{RMT},t} \mathbf{w} - \lambda_{\text{tc}}\|\Delta \mathbf{w}\|_1 - \frac{\eta}{2}\|\Delta \mathbf{w}\|_2^2\right]`,
    implementationSteps: [
      'Engineer 10 strictly causal point-in-time cross-sectional signals (sector-neutral reversal, vol-adjusted momentum, vol asymmetry, Amihud illiquidity, volume shock) mapped date-by-date via average-tie Rank-Gauss, clipped to [-3, 3], mean 0, std 1.',
      'Build 36-fold monthly Purged & Embargoed Walk-Forward CV (h = 5d, e = 5d) and run a 10-trial pure white-noise leakage proof (R^2 = 0, per-asset RBF KRR, inside-fold scaling): Naive 5-Fold SR +10.38 +/- 0.92 vs. Purged WF +0.04 +/- 1.25.',
      'Train pure-NumPy OLS, QR-SVD L2 Ridge (9-point inner Purged K-Fold MSE grid [100..2,000,000], 0/36 boundary hits), vectorized Depth-2 quantile-split GBDT (l2_reg = 80, min_leaf = 100), and lagged EWMA Rank-IC Ensemble; measure marginal 1d and cumulative IC decay.',
      'Clean rolling 252-day correlations via Marchenko-Pastur Constant-Residual clipping + 21d EWMA vol scaling and solve the dollar-neutral (sum w = 0, ||w||_1 <= 2.0, |w_i| <= 5%) L1/L2 TC-aware QP via 2-block ADMM (8.0 bps linear + 0.002 quadratic impact, eta = 0.004).',
      'Export the 5-page ReportLab PDF monograph and web JSON tearsheet with portfolio ablation (Sample No-TC vs. RMT No-TC vs. RMT+TC ADMM vs. Decile), 2x2 GMV vol decomposition, breakeven linear cost (98.3 bps), frequentist DSR across M = 7 real trials, and 16 unittest verification tests.',
    ],
    cvBullets: [
      'Architected a strictly causal 10-feature cross-sectional statistical arbitrage pipeline in pure Python (NumPy/SciPy/Pandas/ReportLab; zero scikit-learn) on a calibrated synthetic 80-equity, 5-sector panel (T = 1,260 days, 756 simulated OOS days, true daily R-squared = 0.26%, optional Stooq loader); showed over 10 white-noise trials (inside-fold scaling, RBF KRR) that Naive 5-Fold CV fabricates Sharpe +10.38 +/- 0.92 vs. +0.04 +/- 1.25 under Purged Walk-Forward CV (h = 5d, e = 5d).',
      'Implemented from-scratch vectorized OLS, QR-SVD L2 Ridge (inner Purged K-Fold MSE tuning, 0/36 boundary hits), depth-2 quantile-split GBDT capturing the parameterized nonlinear liquidity-shock x reversal and vol-regime momentum interactions in the synthetic DGP, and a lagged Rank-IC Ensemble, raising simulated 5d OOS Rank IC from 0.0497 (OLS, NW t = 5.46) to 0.0546 (daily ICIR = 0.44, NW t = 6.07 at L = 12; HH ref 5.82).',
      'Integrated rolling 252-day Marchenko-Pastur RMT denoising (median cond 184.1 to 84.9; zero-alpha GMV OOS vol 13.28% to 11.69% pure RMT / 12.16% with 21d EWMA vol) into a dollar-neutral 2-block ADMM optimizer (8.0 bps linear + quadratic impact eta = 0.004), cutting daily one-way turnover from 39.43% to 4.27% (89.2% reduction) and recovering 2.53 simulated OOS Net Sharpe on the synthetic benchmark (2.76 Gross, -10.52% max DD, 98.3 bps breakeven cost; frequentist DSR = 99.3% across M = 7 real trials, best trial GBDT 2.90 SR / 99.9% DSR) vs. 0.74 (Sample-Cov No-TC), 0.99 (RMT No-TC), and 1.42 (Naive Decile).',
    ],
    interviewDefenseQuestions: [
      {
        question: String.raw`Walk me through every single place where lookahead bias could silently enter your capstone pipeline, and how your unit tests prove it cannot.`,
        answer: String.raw`Five potential leakage vectors: (1) feature normalization across future dates -> prevented by strictly date-by-date cross-sectional Rank-Gauss; (2) overlapping $h$-day return targets straddling train/test splits -> prevented by purging $t_{\text{train}} + h \le t_{\text{test,start}}$ plus a 5-day embargo buffer; (3) covariance estimation using future returns -> prevented by strictly trailing 252-day windows; (4) close-$t$ signals earning bar-$t$ returns -> prevented by explicit 1-bar causal execution timing; (5) hyperparameter selection on the holdout -> prevented by inner Purged K-Fold MSE tuning. Our unittest suite (test_capstone.py, 16 tests) directly perturbs future prices, returns, and volume after a shock index and asserts zero change to all prior features.`,
      },
      {
        question: String.raw`Your Ridge $L_2$ model achieved nearly the same OOS 5-day Rank IC as your Depth-2 GBDT (0.0520 vs. 0.0533), yet lower Net Sharpe (1.92 vs. 2.90). How do you explain that honestly on a synthetic panel?`,
        answer: String.raw`On this calibrated synthetic benchmark ($R^2 = 0.26\%$), variance dominates bias, so after Rank-Gauss normalization linearizes monotonic signals, MSE-tuned Ridge $L_2$ captures most of the main-effect IC ($0.0520$). Depth-2 GBDT recovers incremental orthogonal IC ($0.05325$, sharper 1-day marginal IC $0.0282$ vs. $0.0259$, and stronger tail monotonicity) specifically from the orthogonal pairwise interactions parameterized in universe.py. Ensembling both boosts 5-day Rank IC to $0.0546$ (NW $t = 6.07$), while empirical deployment still requires validating whether those nonlinear interactions persist on point-in-time live equities.`,
      },
      {
        question: String.raw`How did you stress-test transaction costs in the capstone, and how would you extend it to estimate true dollar AUM capacity in production?`,
        answer: String.raw`Inside the capstone backtest, we charge 8.0 bps one-way linear spread plus a quadratic impact penalty (quad_impact_coeff = 0.002, optimizer $\eta = 0.004$) and solve for the **breakeven linear cost** where simulated Net Sharpe hits zero: **98.3 bps** for RMT+TC ADMM (12.3× buffer over 8.0 bps) vs. only **10.9 bps** for raw Sample-Cov Markowitz (No TC) and **12.0 bps** for RMT Markowitz (No TC). In production with real ADV and borrow feeds, I would extend this to a dollar AUM capacity curve using the empirical square-root law $Y\sigma\sqrt{Q/\text{ADV}}$, add multi-factor neutrality $B_t^\top w = 0$ (market beta, sectors, styles), and tilt weights toward slower-decaying signals along the marginal IC decay curve.`,
      },
    ],
  },
];
