import type { CourseModule } from '../types/course';

export const module1: CourseModule = {
  id: 'module-1',
  number: 1,
  shortTitle: 'Stylized Facts & Measures',
  title: 'From Brownian Motion to Empirical Market Microstructure & Stylized Facts',
  subtitle:
    'Bridging Langevin physics to real return distributions, P vs. Q probability measures, volatility clustering, fat tails, and microstructure noise.',
  estimatedHours: 5,
  measureTag: 'Both P & Q',
  simulatorId: 'stylized-facts',
  simulatorBrief: String.raw`Compare synthetic Geometric Brownian Motion (GBM) against a realistic GARCH(1,1) + Student-$t$ + leverage return generator. Toggle fat-tail degrees of freedom $\nu$, volatility persistence $\alpha + \beta$, and leverage correlation $\rho$ to observe excess kurtosis, linear vs. absolute return autocorrelation ($\text{ACF}(r_t) \approx 0$ vs. $\text{ACF}(|r_t|) > 0$), and QQ-plot tail departures in real time.`,
  physicsBridge: {
    physicsConcept: 'Overdamped Langevin / Fokker-Planck Diffusion',
    physicsEquationLatex: String.raw`\frac{\partial p(x,t)}{\partial t} = -\frac{\partial}{\partial x}\left[A(x) p(x,t)\right] + \frac{1}{2}\frac{\partial^2}{\partial x^2}\left[D(x) p(x,t)\right]`,
    quantConcept: 'Geometric Brownian Motion & Conditional Heteroskedastic Log-Returns',
    quantEquationLatex: String.raw`r_t = \ln\!\left(\frac{S_t}{S_{t-1}}\right) = \mu_t + \sigma_t \varepsilon_t, \qquad \sigma_t^2 = \omega + \alpha r_{t-1}^2 + \beta \sigma_{t-1}^2`,
    whereAnalogyBreaks: String.raw`In thermal physics, the heat bath is stationary, ergodic, and indifferent to the Brownian particle. Financial markets are reflexive, non-stationary, and finite-liquidity systems: large price moves trigger margin calls, stop-losses, and volatility-targeting de-leveraging, producing power-law tails ($P(|r|>x)\sim x^{-\zeta}$, $\zeta \approx 3$), multi-scale volatility memory, and asymmetric crash dynamics (the leverage effect).`,
  },
  sections: [
    {
      id: 'm1-s1-gbm-to-returns',
      title: '1.1 From Thermal Diffusion to Log-Returns & Volatility Scaling',
      markdownAndMath: String.raw`In statistical mechanics, Einstein and Langevin modeled the displacement of a colloidal particle bombarded by solvent molecules as a continuous-time diffusion driven by a standard Wiener process $W_t$. In 1900—five years before Einstein—Louis Bachelier proposed arithmetic Brownian motion for French bond prices. To enforce limited liability ($S_t > 0$) and scale invariance across price levels, modern finance applies diffusion to the **logarithm** of the asset price, yielding **Geometric Brownian Motion (GBM)**:

$$dS_t = \mu S_t\,dt + \sigma S_t\,dW_t$$

Applying Ito's lemma to $f(S_t) = \ln S_t$ (with $f'(S) = 1/S$ and $f''(S) = -1/S^2$) introduces the famous **convexity / Ito correction term** $-\frac{1}{2}\sigma^2 dt$:

$$d(\ln S_t) = \left(\mu - \frac{1}{2}\sigma^2\right)dt + \sigma\,dW_t$$

Notice the critical operational consequence for physicists entering quant research: the arithmetic mean drift $\mu$ is **not** the compound growth rate! Because $\mathbb{E}[e^{\sigma W_t}] = e^{\frac{1}{2}\sigma^2 t}$, a zero-arithmetic-drift volatile asset ($\mu = 0, \sigma > 0$) decays almost surely toward zero at median rate $-\frac{1}{2}\sigma^2 t$. This phenomenon—called **volatility drag**—is directly analogous to the difference between ensemble averages and time averages in non-ergodic multiplicative processes (Peters' ergodicity economics).

Over discrete sampling interval $\Delta t$ (e.g., $\Delta t = 1/252$ trading years for daily bars), log-returns $r_t = \ln(S_t / S_{t-\Delta t})$ are **time-additive**:

$$r_{t_0 \to t_N} = \sum_{k=1}^{N} r_{t_k}$$

Under independent increments, variance scales linearly with horizon ($\text{Var}(r_{k\Delta t}) = k\sigma^2\Delta t$), giving the square-root-of-time rule $\sigma_{\text{annual}} = \sqrt{252}\,\sigma_{\text{daily}}$. In real markets, deviations from $\sqrt{k}$ scaling—measured by the **Variance Ratio** $VR(k) = \frac{\text{Var}(r_{k\Delta t})}{k\,\text{Var}(r_{\Delta t})}$—immediately diagnose momentum ($VR(k) > 1$), mean-reversion ($VR(k) < 1$), or microstructure bid-ask bounce.`,
      keyFormulas: [
        {
          label: 'Log-Return SDE (Ito Drift Correction)',
          latex: String.raw`d(\ln S_t) = \left(\mu - \frac{1}{2}\sigma^2\right)dt + \sigma\,dW_t`,
          intuition: 'Multiplicative noise erodes median compound growth by half the variance; minimizing variance directly improves long-run compounding.',
        },
        {
          label: 'Variance Ratio Test Statistic',
          latex: String.raw`VR(k) = \frac{\operatorname{Var}\!\left(\sum_{j=0}^{k-1} r_{t-j}\right)}{k\,\operatorname{Var}(r_t)} = 1 + 2\sum_{j=1}^{k-1}\left(1 - \frac{j}{k}\right)\rho_j`,
          intuition: 'Equals 1 for an uncorrelated random walk; values below 1 signal mean reversion or bid-ask bounce, while values above 1 indicate trending/momentum.',
        },
      ],
      pitfallCallout: {
        title: 'Log-Returns Are Time-Additive, Simple Returns Are Cross-Sectionally Additive',
        body: String.raw`A classic junior quant bug is computing portfolio returns as $\sum_i w_i \ln(S_{i,t}/S_{i,t-1})$. Because $\ln(\sum_i w_i e^{r_i}) \neq \sum_i w_i r_i$, **portfolio aggregation** across assets requires simple returns $R_{i,t} = S_{i,t}/S_{i,t-1} - 1$, whereas **time-series compounding** uses log-returns. The Jensen gap $\frac{1}{2}\left(\sum w_i \sigma_i^2 - w^\top \Sigma w\right)$ is the rebalancing bonus (diversification return).`,
      },
      pythonSnippet: {
        title: 'Computing Log vs. Simple Returns & Variance Ratio Diagnostics',
        code: `import numpy as np

def variance_ratio(log_returns: np.ndarray, k: int) -> float:
    """Lo-MacKinlay variance ratio VR(k) on a 1D array of log-returns."""
    r = np.asarray(log_returns, dtype=float)
    var_1 = np.var(r, ddof=1)
    # Overlapping k-period log-returns via cumulative sums
    csum = np.concatenate([[0.0], np.cumsum(r)])
    r_k = csum[k:] - csum[:-k]
    var_k = np.var(r_k, ddof=1)
    return float(var_k / (k * var_1))

rng = np.random.default_rng(42)
gbm_rets = rng.normal(0.0003, 0.012, size=2520)
print(f"GBM VR(5)  = {variance_ratio(gbm_rets, 5):.3f}")
print(f"GBM VR(20) = {variance_ratio(gbm_rets, 20):.3f}")`,
        explanation:
          'Uses cumulative sums to form exact multi-horizon log-returns in O(N) time and tests whether volatility scales as sqrt(k).',
      },
    },
    {
      id: 'm1-s2-p-vs-q',
      title: '1.2 The Great Divide: P-Measure (Statistical Alpha) vs. Q-Measure (Arbitrage-Free Pricing)',
      markdownAndMath: String.raw`Before touching any quant model, you must internalize the single most important conceptual dichotomy in quantitative finance: the distinction between the **physical probability measure $\mathbb{P}$** and the **risk-neutral pricing measure $\mathbb{Q}$**.

1. **The $\mathbb{P}$-Measure (Buy-Side / Alpha / Statistical Arbitrage / Risk Management):**
   Under $\mathbb{P}$, assets evolve according to their *actual observed historical dynamics*, including real risk premia and predictive alpha $\mu_t$:
   $$dS_t = \mu_t S_t\,dt + \sigma_t S_t\,dW_t^{\mathbb{P}}$$
   Your job on a quant research / alpha desk (Two Sigma, Citadel GQS, DE Shaw, RenTech, HRT) is to forecast $\mu_t$ and $\sigma_t$ under $\mathbb{P}$, construct high-Sharpe portfolios, and manage real-world drawdown risk.

2. **The $\mathbb{Q}$-Measure (Sell-Side / Derivatives Pricing / Market Making):**
   Under $\mathbb{Q}$, discounted asset prices $e^{-rt} S_t$ are **martingales**:
   $$dS_t = r S_t\,dt + \sigma_t S_t\,dW_t^{\mathbb{Q}}$$
   By **Girsanov's Theorem**, switching from $\mathbb{P}$ to $\mathbb{Q}$ shifts the Brownian motion by the **market price of risk** (instantaneous Sharpe ratio) $\lambda_t = \frac{\mu_t - r}{\sigma_t}$:
   $$dW_t^{\mathbb{Q}} = dW_t^{\mathbb{P}} + \lambda_t\,dt$$
   Crucially, the **diffusion coefficient $\sigma_t$ is invariant** under an equivalent change of measure! Only the drift changes. Why does $\mathbb{Q}$ exist? Because if you can dynamically replicate a derivative payoff via delta hedging (Module 2), the option's no-arbitrage price cannot depend on anyone's subjective forecast of $\mu_t$.

A helpful physics analogy: $\mathbb{P}$ is like measuring the actual trajectory of particles in a tilted external potential $V(x)$ (you care deeply about the drift force $-\nabla V$). $\mathbb{Q}$ is like performing a **gauge transformation** (or moving to a co-moving reference frame) that eliminates the drift force completely so that pricing reduces to an unbiased expectation $\mathbb{E}^{\mathbb{Q}}[e^{-rT} \Phi(S_T)]$.`,
      keyFormulas: [
        {
          label: 'Girsanov Measure Change (Radon-Nikodym Derivative)',
          latex: String.raw`\left.\frac{d\mathbb{Q}}{d\mathbb{P}}\right|_{\mathcal{F}_T} = \exp\!\left(-\int_0^T \lambda_s\,dW_s^{\mathbb{P}} - \frac{1}{2}\int_0^T \lambda_s^2\,ds\right), \quad \lambda_s = \frac{\mu_s - r}{\sigma_s}`,
          intuition: 'Reweights sample paths exponentially so that risky assets earn exactly the risk-free rate in expectation while preserving zero-probability sets and local volatility.',
        },
        {
          label: 'Fundamental Theorem of Asset Pricing',
          latex: String.raw`V_0 = \mathbb{E}^{\mathbb{Q}}\!\left[e^{-rT} V_T \mid \mathcal{F}_0\right] \quad \Longleftrightarrow \quad \text{No Free Lunch with Vanishing Risk (NFLVR)}`,
          intuition: 'Absence of arbitrage is mathematically equivalent to the existence of at least one equivalent martingale measure Q.',
        },
      ],
      pitfallCallout: {
        title: 'Never Mix P-Measure Risk Forecasts with Q-Measure Implied Probabilities',
        body: String.raw`Option-implied distributions extracted from out-of-the-money puts via Breeden-Litzenberger ($q(K) = e^{rT}\partial^2 C/\partial K^2$) live in $\mathbb{Q}$, NOT $\mathbb{P}$. Because investors pay a hefty crash insurance premium, $\mathbb{Q}$ assigns much higher probability to left-tail crashes than $\mathbb{P}$. Computing VaR under $\mathbb{Q}$ overstates crash frequencies; pricing an exotic option under $\mathbb{P}$ creates instant arbitrage against you.`,
      },
      pythonSnippet: {
        title: 'Visualizing P vs. Q Density Shift via Girsanov Reweighting',
        code: `import numpy as np

rng = np.random.default_rng(7)
T, r, mu, sigma = 1.0, 0.04, 0.14, 0.25
lam = (mu - r) / sigma  # Market price of risk (Sharpe = 0.40)

W_P = rng.normal(0.0, np.sqrt(T), size=200_000)
S_T = 100.0 * np.exp((mu - 0.5 * sigma**2) * T + sigma * W_P)

# Radon-Nikodym weights dQ/dP
weights = np.exp(-lam * W_P - 0.5 * lam**2 * T)
E_P_S = np.mean(S_T)
E_Q_S = np.mean(weights * S_T)

print(f"E_P[S_T] = {E_P_S:.2f} (theory {100*np.exp(mu*T):.2f})")
print(f"E_Q[S_T] = {E_Q_S:.2f} (theory {100*np.exp(r*T):.2f})")`,
        explanation:
          'Demonstrates Girsanov numerically: reweighting the exact same simulated P-measure paths by dQ/dP transforms E[S_T] from S_0 exp(mu T) to S_0 exp(r T) without touching pathwise volatility.',
      },
    },
    {
      id: 'm1-s3-stylized-facts',
      title: '1.3 Empirical Stylized Facts: Fat Tails, Volatility Clustering & the Leverage Effect',
      markdownAndMath: String.raw`When Cont (2001) catalogued statistical regularities universal across equities, FX, commodities, and crypto—the **stylized facts of financial returns**—every single one violated constant-volatility Gaussian GBM:

1. **Absence of Linear Autocorrelation:** For liquid assets at horizons from minutes to days, $\operatorname{Corr}(r_t, r_{t-\ell}) \approx 0$ for $\ell \ge 1$. Any strong linear autocorrelation would be trivially arbitraged away by market makers.
2. **Heavy (Leptokurtic) Power-Law Tails:** Empirical excess kurtosis $\kappa_{\text{ex}} = \frac{\mathbb{E}[(r-\mu)^4]}{\sigma^4} - 3$ is typically between $5$ and $30$ for daily equities (Gaussian $= 0$). Extreme returns obey an **inverse cubic power law**:
   $$\mathbb{P}(|r_t| > x) \sim C\, x^{-\zeta}, \qquad \zeta \approx 3$$
   A $6\sigma$ daily move happens roughly once every few years in real equity indices, whereas under a Gaussian it should occur once every $500{,}000{,}000$ years!
3. **Volatility Clustering (Long Memory in $|r_t|$ and $r_t^2$):** Although $\operatorname{ACF}(r_t, \ell) \approx 0$, the autocorrelation of *absolute* or *squared* returns is strongly positive and decays slowly like a power law $\ell^{-\gamma}$ ($\gamma \in [0.2, 0.4]$):
   $$\operatorname{Corr}(|r_t|, |r_{t-\ell}|) > 0 \quad \text{for } \ell = 1, 2, \dots, 50\text{+ days}$$
   Bollerslev's **GARCH(1,1)** model captures the first-order dynamics:
   $$\sigma_t^2 = \omega + \alpha r_{t-1}^2 + \beta \sigma_{t-1}^2, \qquad \alpha + \beta < 1$$
   with unconditional variance $\bar{\sigma}^2 = \frac{\omega}{1 - \alpha - \beta}$ and volatility shock half-life $\tau_{1/2} = \frac{-\ln 2}{\ln(\alpha + \beta)}$.
4. **The Leverage Effect (Return-Volatility Asymmetry):** Negative equity returns are strongly correlated with *future* increases in volatility:
   $$\operatorname{Corr}(r_t, \sigma_{t+\ell}^2) < 0 \quad \text{for } \ell > 0$$
   Economically, falling equity value increases a firm's debt-to-equity leverage and triggers risk-off forced selling. Asymmetric models like **GJR-GARCH** or **EGARCH** add an indicator $\mathbb{I}(r_{t-1} < 0)$ to capture this asymmetry.`,
      keyFormulas: [
        {
          label: 'GARCH(1,1) Conditional Variance & Persistence',
          latex: String.raw`\sigma_t^2 = \omega + \alpha r_{t-1}^2 + \beta \sigma_{t-1}^2, \qquad \bar{\sigma}^2 = \frac{\omega}{1 - \alpha - \beta}`,
          intuition: 'Today is turbulent if yesterday had a large squared shock (alpha) or already had high variance (beta); alpha + beta near 0.97 means volatility regimes persist for weeks.',
        },
        {
          label: 'Student-t Excess Kurtosis',
          latex: String.raw`\kappa_{\text{ex}}(t_\nu) = \frac{6}{\nu - 4} \quad (\text{for } \nu > 4)`,
          intuition: 'Even before adding GARCH volatility clustering, Student-t innovations with nu = 5 yield excess kurtosis of 6; combined with GARCH, unconditional tails become even heavier.',
        },
        {
          label: 'Hill Tail-Index Estimator',
          latex: String.raw`\hat{\zeta}_{\text{Hill}} = \left(\frac{1}{k}\sum_{i=1}^{k} \ln\frac{|r|_{(i)}}{|r|_{(k+1)}}\right)^{-1}`,
          intuition: 'Estimates the power-law tail exponent zeta from the k largest order statistics; values near 3 confirm the inverse cubic law and warn that sample fourth moments may be unstable.',
        },
      ],
      pitfallCallout: {
        title: 'Sample Kurtosis Has Enormous Estimation Variance Under Power-Law Tails',
        body: String.raw`If true return tails follow $\zeta \approx 3$, the theoretical 4th moment $\mathbb{E}[r^4]$ is strictly **infinite**! That means sample kurtosis never converges as $N \to \infty$—a single crash day (like Oct 19, 1987 or Mar 16, 2020) can double the estimated kurtosis. In production risk systems, prefer robust tail metrics such as Expected Shortfall (CVaR), Hill tail index, or quantile ratios over raw sample kurtosis.`,
      },
      pythonSnippet: {
        title: 'Testing Stylized Facts: ACF(r) vs. ACF(|r|) & Leverage Correlation',
        code: `import numpy as np

def sample_acf(x: np.ndarray, max_lag: int = 10) -> np.ndarray:
    x = x - np.mean(x)
    denom = np.dot(x, x)
    return np.array([np.dot(x[lag:], x[:-lag]) / denom for lag in range(1, max_lag + 1)])

def leverage_corr(r: np.ndarray, lag: int = 1) -> float:
    """Corr(r_t, r_{t+lag}^2): negative values indicate the leverage effect."""
    return float(np.corrcoef(r[:-lag], r[lag:]**2)[0, 1])

# Simulate asymmetric GJR-GARCH(1,1) with Student-t(6) shocks
rng = np.random.default_rng(123)
n = 3000
omega, alpha, gamma, beta = 2e-6, 0.04, 0.09, 0.88
r = np.zeros(n)
sig2 = np.full(n, omega / (1 - alpha - 0.5 * gamma - beta))
z = rng.standard_t(df=6, size=n) * np.sqrt((6 - 2) / 6)  # unit variance

for t in range(1, n):
    neg = 1.0 if r[t - 1] < 0 else 0.0
    sig2[t] = omega + (alpha + gamma * neg) * r[t - 1]**2 + beta * sig2[t - 1]
    r[t] = np.sqrt(sig2[t]) * z[t]

print("ACF(r)[1..5]  :", np.round(sample_acf(r, 5), 3))
print("ACF(|r|)[1..5]:", np.round(sample_acf(np.abs(r), 5), 3))
print("Leverage lag 1:", round(leverage_corr(r, 1), 3))`,
        explanation:
          'Simulates a GJR-GARCH(1,1) process with unit-variance Student-t innovations and verifies zero linear ACF, persistent positive ACF(|r|), and negative return-to-future-variance leverage correlation.',
      },
    },
    {
      id: 'm1-s4-microstructure-noise',
      title: '1.4 High-Frequency Microstructure: Bid-Ask Bounce & the Epps Effect',
      markdownAndMath: String.raw`Zooming in from daily closes to tick-by-tick transaction prices reveals a breakdown analogous to zooming below the mean free path in fluid mechanics: the continuum diffusion approximation breaks down into discrete **market microstructure**.

**1. Roll's Bid-Ask Bounce Model (1984):**
Suppose the latent "efficient" mid-price follows a random walk $m_t = m_{t-1} + u_t$ with $\operatorname{Var}(u_t) = \sigma_u^2$, but observed transaction prices bounce randomly between the bid and ask separated by spread $s$:

$$p_t = m_t + \frac{s}{2} q_t, \qquad q_t \in \{-1, +1\} \text{ i.i.d.}$$

Then observed price changes $\Delta p_t = u_t + \frac{s}{2}(q_t - q_{t-1})$ have **negative first-order autocovariance**:

$$\operatorname{Cov}(\Delta p_t, \Delta p_{t-1}) = -\frac{s^2}{4} \implies \hat{s}_{\text{Roll}} = 2\sqrt{-\operatorname{Cov}(\Delta p_t, \Delta p_{t-1})}$$

Moreover, naive **Realized Variance** $RV = \sum_{i=1}^M (\Delta p_i)^2$ becomes severely upward biased as sampling frequency $M \to \infty$, because the microstructure noise variance $M \cdot \frac{s^2}{2}$ diverges while the true integrated variance $\int_0^T \sigma_t^2 dt$ stays finite! This produces the classic **volatility signature plot**, where $RV$ explodes at 1-second sampling and stabilizes around 5-minute bars (or requires two-scale / realized kernel estimators).

**2. The Epps Effect (1979):**
Empirical correlations $\hat{\rho}_{ij}(\Delta t)$ between two stocks drop systematically toward zero as the sampling interval $\Delta t$ shrinks below a few minutes. Why? Asynchronous trading and finite information-propagation latency mean that when Stock A moves at $t$, Stock B's reaction arrives at $t + \tau$ ($\tau \sim 100\text{ ms}$ to $30\text{ s}$). Synchronous correlation misses this lead-lag cross-covariance; Hayashi-Yoshida estimators recover the true integrated covariance without artificial grid interpolation.`,
      keyFormulas: [
        {
          label: 'Roll Effective Spread Estimator',
          latex: String.raw`\hat{s}_{\text{Roll}} = 2\sqrt{\max\!\left(0, -\operatorname{Cov}(\Delta p_t, \Delta p_{t-1})\right)}`,
          intuition: 'Measures the hidden transaction cost purely from the negative lag-1 bounce in trade prices, without even needing order-book quotes.',
        },
        {
          label: 'Microstructure-Contaminated Realized Variance',
          latex: String.raw`\mathbb{E}\!\left[\sum_{i=1}^{M} (\Delta p_i)^2\right] = \int_0^T \sigma_t^2\,dt + 2M\sigma_\eta^2`,
          intuition: 'Sampling faster does not reduce variance error forever—noise variance scales linearly with observation count M, creating a bias-variance trade-off.',
        },
      ],
      pitfallCallout: {
        title: 'Fake High-Frequency Mean-Reversion Alpha from Bid-Ask Bounce',
        body: String.raw`If you backtest a tick-level mean-reversion strategy using **trade prints** (last price) instead of executable bid/ask quotes, Roll's negative lag-1 autocorrelation looks like a Sharpe 10 money printer: buy after a down-tick, sell after an up-tick! In reality, the down-tick happened at the bid and the up-tick at the ask—you would be buying at the ask and selling at the bid, losing the full spread $s$ on every round trip.`,
      },
      pythonSnippet: {
        title: 'Roll Bid-Ask Bounce & Volatility Signature Plot Bias',
        code: `import numpy as np

rng = np.random.default_rng(99)
n_secs = 23_400  # 6.5-hour trading day in seconds
sigma_daily = 0.015
dt_sec = 1.0 / n_secs
mid = 100.0 + np.cumsum(rng.normal(0.0, 100.0 * sigma_daily * np.sqrt(dt_sec), size=n_secs))

spread = 0.04  # 4-cent spread
q = rng.choice([-1.0, 1.0], size=n_secs)
trade_price = mid + 0.5 * spread * q

dp = np.diff(trade_price)
cov1 = np.cov(dp[1:], dp[:-1])[0, 1]
roll_spread = 2.0 * np.sqrt(max(0.0, -cov1))

for step in [1, 5, 30, 300]:
    sub = trade_price[::step]
    rv_ann_vol = np.sqrt(np.sum(np.diff(np.log(sub))**2) * 252)
    print(f"Sampling {step:3d}s -> Annualized RV = {rv_ann_vol:.3f}")
print(f"True spread = {spread:.3f}, Roll estimate = {roll_spread:.4f}")`,
        explanation:
          'Shows how 1-second realized volatility explodes dramatically above the true 23.8% annualized level due to 4-cent bid-ask bounce, while Roll’s formula accurately recovers the spread.',
      },
    },
  ],
  quizzes: [
    {
      id: 'm1-q1',
      difficulty: 'Conceptual',
      prompt: String.raw`An equity index has zero arithmetic drift ($\mu = 0$) and annualized volatility $\sigma = 40\%$ under Geometric Brownian Motion $dS_t = \sigma S_t\,dW_t$. After $T = 10$ years starting at $S_0 = 100$, what are $\mathbb{E}[S_{10}]$ and the median value $\operatorname{Median}(S_{10})$?`,
      options: [
        String.raw`$\mathbb{E}[S_{10}] = 100$ and $\operatorname{Median}(S_{10}) = 100$`,
        String.raw`$\mathbb{E}[S_{10}] = 100$ and $\operatorname{Median}(S_{10}) = 100\,e^{-0.8} \approx 44.93$`,
        String.raw`$\mathbb{E}[S_{10}] = 100\,e^{-0.8} \approx 44.93$ and $\operatorname{Median}(S_{10}) = 100$`,
        String.raw`$\mathbb{E}[S_{10}] = 100\,e^{0.8} \approx 222.55$ and $\operatorname{Median}(S_{10}) = 100$`,
      ],
      correctIndex: 1,
      explanation: String.raw`Since $dS_t = \sigma S_t\,dW_t$ is a martingale, $\mathbb{E}[S_T] = S_0 = 100$. However, by Ito's lemma, $\ln(S_T/S_0) = -\frac{1}{2}\sigma^2 T + \sigma W_T \sim \mathcal{N}(-\frac{1}{2}\sigma^2 T, \sigma^2 T)$. Because the exponential function is strictly increasing, the median of $S_T$ is $S_0 \exp(-\frac{1}{2}\sigma^2 T) = 100 \exp(-0.5 \times 0.16 \times 10) = 100 e^{-0.8} \approx 44.93$. Most sample paths lose more than half their value while rare right-tail paths keep the ensemble mean at 100.`,
    },
    {
      id: 'm1-q2',
      difficulty: 'Derivation',
      prompt: String.raw`In a stationary GARCH(1,1) model $\sigma_t^2 = \omega + \alpha r_{t-1}^2 + \beta \sigma_{t-1}^2$ with $\omega = 2\times 10^{-6}$, $\alpha = 0.08$, and $\beta = 0.90$, what is the unconditional annualized volatility (assuming 252 trading days/year) and the approximate volatility shock half-life?`,
      options: [
        String.raw`Annualized vol $\approx 15.87\%$, half-life $\approx 34.3$ days`,
        String.raw`Annualized vol $\approx 10.00\%$, half-life $\approx 6.9$ days`,
        String.raw`Annualized vol $\approx 22.45\%$, half-life $\approx 13.5$ days`,
        String.raw`Annualized vol $\approx 15.87\%$, half-life $\approx 6.9$ days`,
      ],
      correctIndex: 0,
      explanation: String.raw`The unconditional daily variance is $\bar{\sigma}^2 = \frac{\omega}{1 - \alpha - \beta} = \frac{2\times 10^{-6}}{1 - 0.98} = 10^{-4}$, so daily vol is $\bar{\sigma} = 0.01 = 1\%$. Annualized vol is $0.01\sqrt{252} \approx 15.87\%$. Conditional variance shocks decay geometrically at rate $(\alpha+\beta)^k = 0.98^k$, giving half-life $k_{1/2} = \frac{-\ln 2}{\ln(0.98)} \approx \frac{0.6931}{0.0202} \approx 34.3$ trading days.`,
    },
    {
      id: 'm1-q3',
      difficulty: 'QR Interview',
      prompt: String.raw`Suppose a stock's observed transaction price satisfies Roll's model $p_t = m_t + \frac{s}{2} q_t$, where $m_t$ is a martingale with increment variance $\sigma_u^2$ and $q_t \in \{-1,+1\}$ are i.i.d. signs independent of $m_t$. What is the lag-1 autocorrelation $\rho_1 = \operatorname{Corr}(\Delta p_t, \Delta p_{t-1})$ as $\sigma_u \to 0$ (ultra-high frequency)?`,
      options: [
        String.raw`$\rho_1 \to 0$`,
        String.raw`$\rho_1 \to -1$`,
        String.raw`$\rho_1 \to -1/2$`,
        String.raw`$\rho_1 \to -1/4$`,
      ],
      correctIndex: 2,
      explanation: String.raw`We have $\Delta p_t = u_t + \frac{s}{2}(q_t - q_{t-1})$. The variance is $\operatorname{Var}(\Delta p_t) = \sigma_u^2 + \frac{s^2}{4}(\operatorname{Var}(q_t) + \operatorname{Var}(q_{t-1})) = \sigma_u^2 + \frac{s^2}{2}$. The lag-1 autocovariance is $\operatorname{Cov}(\Delta p_t, \Delta p_{t-1}) = \frac{s^2}{4}\operatorname{Cov}(-q_{t-1}, q_{t-1}) = -\frac{s^2}{4}$. Therefore $\rho_1 = \frac{-s^2/4}{\sigma_u^2 + s^2/2} \to -\frac{1}{2}$ as $\sigma_u \to 0$.`,
    },
    {
      id: 'm1-q4',
      difficulty: 'Conceptual',
      prompt: String.raw`Under Girsanov's theorem, moving from the physical measure $\mathbb{P}$ to the risk-neutral measure $\mathbb{Q}$ in a diffusion model $dS_t = \mu S_t\,dt + \sigma S_t\,dW_t^{\mathbb{P}}$ modifies which parameters?`,
      options: [
        String.raw`Both $\mu$ and $\sigma$ are scaled down by the market price of risk $\lambda$.`,
        String.raw`Only the drift changes from $\mu$ to $r$; the instantaneous diffusion coefficient $\sigma$ is strictly unchanged.`,
        String.raw`Only the volatility $\sigma$ increases to reflect risk aversion; the drift $\mu$ stays unchanged.`,
        String.raw`The measure change replaces Brownian increments with Student-$t$ increments.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Because $\mathbb{Q}$ and $\mathbb{P}$ are equivalent measures (they agree on all probability-zero events), quadratic variation $\langle \ln S \rangle_t = \int_0^t \sigma_s^2\,ds$ is a pathwise almost-sure property and MUST be identical under both measures. Girsanov shifts only the drift by $-\sigma \lambda\,dt = -(\mu - r)\,dt$, leaving $\sigma$ invariant.`,
    },
  ],
  codeLab: {
    id: 'm1-lab-stylized-facts',
    title: 'Implement Empirical Stylized-Facts Diagnostics & Hill Tail Estimator',
    repoPath: 'quantlab/data/synthetic_market.py',
    objective:
      'Write a clean diagnostic function that computes annualized volatility, excess kurtosis, lag-1 return ACF, lag-1 absolute-return ACF, leverage correlation, and the Hill tail-index estimator on synthetic GARCH + fat-tail returns.',
    starterCode: `import numpy as np


def compute_stylized_facts(returns: np.ndarray, tail_fraction: float = 0.05) -> dict[str, float]:
    """Compute core empirical stylized facts on a 1D array of daily log-returns."""
    r = np.asarray(returns, dtype=float)
    # TODO 1: Annualized volatility (sqrt(252) * std with ddof=1)
    ann_vol = 0.0

    # TODO 2: Excess kurtosis: E[(r - mean)^4] / std^4 - 3
    excess_kurtosis = 0.0

    # TODO 3: Lag-1 autocorrelation of r and of |r|
    acf_r_lag1 = 0.0
    acf_abs_r_lag1 = 0.0

    # TODO 4: Leverage correlation Corr(r_t, r_{t+1}^2)
    leverage_lag1 = 0.0

    # TODO 5: Hill tail index on top k = max(10, int(tail_fraction * len(r))) |r| values
    hill_alpha = 0.0

    return {
        "ann_vol": ann_vol,
        "excess_kurtosis": excess_kurtosis,
        "acf_r_lag1": acf_r_lag1,
        "acf_abs_r_lag1": acf_abs_r_lag1,
        "leverage_lag1": leverage_lag1,
        "hill_alpha": hill_alpha,
    }
`,
    solutionCode: `import numpy as np


def compute_stylized_facts(returns: np.ndarray, tail_fraction: float = 0.05) -> dict[str, float]:
    """Compute core empirical stylized facts on a 1D array of daily log-returns."""
    r = np.asarray(returns, dtype=float)
    mu = float(np.mean(r))
    centered = r - mu
    std = float(np.std(r, ddof=1))
    ann_vol = float(std * np.sqrt(252.0))

    m4 = float(np.mean(centered**4))
    m2 = float(np.mean(centered**2))
    excess_kurtosis = float(m4 / (m2**2) - 3.0)

    acf_r_lag1 = float(np.corrcoef(r[:-1], r[1:])[0, 1])
    abs_r = np.abs(r)
    acf_abs_r_lag1 = float(np.corrcoef(abs_r[:-1], abs_r[1:])[0, 1])
    leverage_lag1 = float(np.corrcoef(r[:-1], r[1:] ** 2)[0, 1])

    sorted_abs = np.sort(abs_r)[::-1]
    k = max(10, int(tail_fraction * len(r)))
    k = min(k, len(r) - 2)
    threshold = max(sorted_abs[k], 1e-12)
    hill_alpha = float(1.0 / np.mean(np.log(sorted_abs[:k] / threshold)))

    return {
        "ann_vol": ann_vol,
        "excess_kurtosis": excess_kurtosis,
        "acf_r_lag1": acf_r_lag1,
        "acf_abs_r_lag1": acf_abs_r_lag1,
        "leverage_lag1": leverage_lag1,
        "hill_alpha": hill_alpha,
    }
`,
    mathHintLatex: String.raw`\hat{\zeta}_{\text{Hill}} = \left[\frac{1}{k}\sum_{i=1}^{k}\ln\frac{|r|_{(i)}}{|r|_{(k+1)}}\right]^{-1}, \qquad \kappa_{\text{ex}} = \frac{\frac{1}{N}\sum (r_t - \bar{r})^4}{\left(\frac{1}{N}\sum (r_t - \bar{r})^2\right)^2} - 3`,
    verificationCommand: String.raw`python -m unittest quantlab.tests.test_projects.TestDataAndStylizedFacts -v`,
  },
};
