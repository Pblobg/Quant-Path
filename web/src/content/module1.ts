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
  simulatorBrief: String.raw`Simulate a symmetric GARCH(1,1) + Student-$t$ + Merton Poisson jump return generator and benchmark its tails against a Gaussian $\mathcal{N}(0,1)$. Adjust Student-$t$ degrees of freedom $\nu$, shock weight $\alpha$, persistence $\beta$ (clamped to $\alpha + \beta \le 0.985$), jump intensity $\lambda$, and horizon $T$ to inspect the $\pm 2\sigma_t$ volatility envelope, excess kurtosis, empirical vs. Gaussian $99\%$ VaR, $\log_{10}$ return density tails, and $\text{ACF}(r_t) \approx 0$ vs. $\text{ACF}(|r_t|) > 0$ with $95\%$ Bartlett bands.`,
  physicsBridge: {
    physicsConcept: 'Overdamped Langevin / Fokker-Planck Diffusion',
    physicsEquationLatex: String.raw`\frac{\partial p(x,t)}{\partial t} = -\frac{\partial}{\partial x}\left[A(x) p(x,t)\right] + \frac{1}{2}\frac{\partial^2}{\partial x^2}\left[D(x) p(x,t)\right]`,
    quantConcept: 'Geometric Brownian Motion & Conditional Heteroskedastic Log-Returns',
    quantEquationLatex: String.raw`r_t = \ln\!\left(\frac{S_t}{S_{t-1}}\right) = \mu_t + a_t, \quad a_t = \sigma_t \varepsilon_t, \quad \sigma_t^2 = \omega + \alpha a_{t-1}^2 + \beta \sigma_{t-1}^2`,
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

Notice the critical operational consequence for physicists entering quant research: the arithmetic mean drift $\mu$ is **not** the compound growth rate! Because $\mathbb{E}[e^{\sigma W_t}] = e^{\frac{1}{2}\sigma^2 t}$, a zero-arithmetic-drift volatile asset ($\mu = 0, \sigma > 0$) decays almost surely toward zero with median log-return $-\frac{1}{2}\sigma^2 t$ (i.e., exponential median decay rate $-\frac{1}{2}\sigma^2$ per unit time, $\operatorname{Median}(S_t) = S_0 e^{-\frac{1}{2}\sigma^2 t}$). This phenomenon—called **volatility drag**—is directly analogous to the difference between ensemble averages and time averages in non-ergodic multiplicative processes (Peters' ergodicity economics).

Over discrete sampling interval $\Delta t$ (e.g., $\Delta t = 1/252$ trading years for daily bars), log-returns $r_t = \ln(S_t / S_{t-\Delta t})$ are **time-additive**:

$$r_{t_0 \to t_N} = \sum_{k=1}^{N} r_{t_k}$$

Under uncorrelated, constant-variance (covariance-stationary) increments, variance scales linearly with horizon ($\text{Var}(r_{k\Delta t}) = k\sigma^2\Delta t$), giving the square-root-of-time rule $\sigma_{\text{annual}} = \sqrt{252}\,\sigma_{\text{daily}}$. In real markets, deviations from $\sqrt{k}$ scaling—measured by the **Variance Ratio** $VR(k) = \frac{\text{Var}(r_{k\Delta t})}{k\,\text{Var}(r_{\Delta t})}$—immediately diagnose momentum ($VR(k) > 1$), mean-reversion ($VR(k) < 1$), or microstructure bid-ask bounce.`,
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
        body: String.raw`A classic junior quant bug is computing portfolio returns as $\sum_i w_i \ln(S_{i,t}/S_{i,t-1})$. Because $\ln(\sum_i w_i e^{r_i}) \neq \sum_i w_i r_i$ (for fully invested portfolios with $\sum_i w_i = 1$; long-short portfolios with $\sum_i w_i = 0$ require $1 + \sum_i w_i R_{i,t}$), **portfolio aggregation** across assets requires simple returns $R_{i,t} = S_{i,t}/S_{i,t-1} - 1$, whereas **time-series compounding** uses log-returns. For fully invested weights ($\sum_i w_i = 1$), the Fernholz excess growth rate (Jensen gap) $\frac{1}{2}\left(\sum_i w_i \sigma_i^2 - w^\top \Sigma w\right)$ is the continuous-time rebalancing bonus (diversification return).`,
      },
      pythonSnippet: {
        title: 'Computing Log vs. Simple Returns & Variance Ratio Diagnostics',
        code: `import numpy as np

def variance_ratio(log_returns: np.ndarray, k: int) -> float:
    """Unbiased overlapping Lo-MacKinlay (1988) variance ratio VR(k)."""
    r = np.asarray(log_returns, dtype=float)
    n = len(r)
    if k < 1 or k >= n:
        raise ValueError(f"k must satisfy 1 <= k < len(log_returns) ({n}), got {k}.")
    mu = float(np.mean(r))
    var_1 = float(np.sum((r - mu) ** 2) / (n - 1))
    # Overlapping k-period log-returns via cumulative sums
    csum = np.concatenate([[0.0], np.cumsum(r)])
    r_k = csum[k:] - csum[:-k]
    m = k * (n - k + 1) * (1.0 - k / n)
    var_k = float(np.sum((r_k - k * mu) ** 2) / m)
    return float(var_k / var_1)

rng = np.random.default_rng(42)
gbm_rets = rng.normal(0.0003, 0.012, size=2520)
print(f"GBM VR(5)  = {variance_ratio(gbm_rets, 5):.3f}")
print(f"GBM VR(20) = {variance_ratio(gbm_rets, 20):.3f}")`,
        explanation:
          'Uses cumulative sums in O(N) time with the exact Lo-MacKinlay unbiased overlapping denominator m = k(N - k + 1)(1 - k/N) and drift k * r_bar to avoid finite-sample downward bias.',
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

A helpful physics analogy: $\mathbb{P}$ tracks particle trajectories in a tilted external potential $V(x)$ where the physical drift force matters directly. Moving to $\mathbb{Q}$ does **not** shift the sample paths (unlike a Galilean coordinate change) and does **not** set drift to zero on $S_t$—it shifts drift from $\mu_t$ to $r$ (removing excess drift on *discounted* prices $e^{-rt}S_t$) by exponentially reweighting the exact same sample paths, directly analogous to **importance sampling**, **Doob's $h$-transform**, or tilting a Euclidean path-integral action. Valid measure change requires $\mathbb{E}^{\mathbb{P}}[d\mathbb{Q}/d\mathbb{P}] = 1$ (guaranteed, e.g., by **Novikov's condition** $\mathbb{E}^{\mathbb{P}}[\exp(\frac{1}{2}\int_0^T \lambda_s^2\,ds)] < \infty$).`,
      keyFormulas: [
        {
          label: 'Girsanov Measure Change (Radon-Nikodym Derivative)',
          latex: String.raw`\left.\frac{d\mathbb{Q}}{d\mathbb{P}}\right|_{\mathcal{F}_T} = \exp\!\left(-\int_0^T \lambda_s\,dW_s^{\mathbb{P}} - \frac{1}{2}\int_0^T \lambda_s^2\,ds\right), \quad \lambda_s = \frac{\mu_s - r}{\sigma_s}`,
          intuition: String.raw`Under Novikov's condition ($\mathbb{E}^{\mathbb{P}}[\exp(\frac{1}{2}\int_0^T \lambda_s^2\,ds)] < \infty$), reweights sample paths exponentially so risky assets earn $r$ in expectation (zero excess drift on $e^{-rt}S_t$) while preserving null sets and diffusion $\sigma_t$.`,
        },
        {
          label: 'Fundamental Theorems of Asset Pricing (1st & 2nd FTAP)',
          latex: String.raw`\exists\,\mathbb{Q}\sim\mathbb{P}\text{ (local/}\sigma\text{-martingale) with } V_0 = \mathbb{E}^{\mathbb{Q}}\!\left[e^{-rT} V_T \mid \mathcal{F}_0\right] \;\Longleftrightarrow\; \text{NFLVR}`,
          intuition: String.raw`1st FTAP: No Free Lunch with Vanishing Risk is equivalent to the existence of at least one equivalent local/$\sigma$-martingale measure $\mathbb{Q}$. 2nd FTAP: $\mathbb{Q}$ is unique if and only if the market is complete (all payoffs replicable).`,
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
   A $6\sigma$ daily move happens roughly once every few years in real equity indices, whereas under a Gaussian (two-sided $\mathbb{P}(|Z|>6) \approx 1.97 \times 10^{-9}$) it should occur once every **$\sim 507$ million trading days**—i.e., roughly once every **$2.01$ million trading years** at 252 trading days/year ($\sim 1.39$ million calendar years, or $\sim 4.02$ million trading years one-sided)!
3. **Volatility Clustering (Long Memory in $|r_t|$ and $r_t^2$):** Although $\operatorname{ACF}(r_t, \ell) \approx 0$, the autocorrelation of *absolute* or *squared* returns is strongly positive and decays slowly like a power law $\ell^{-\gamma}$ ($\gamma \in [0.2, 0.4]$):
   $$\operatorname{Corr}(|r_t|, |r_{t-\ell}|) > 0 \quad \text{for } \ell = 1, 2, \dots, 50\text{+ days}$$
   Bollerslev's **GARCH(1,1)** model captures short- to medium-horizon clustering using **mean-centered** shocks $a_t = r_t - \mu_t = \sigma_t \varepsilon_t$ (with i.i.d. $\mathbb{E}[\varepsilon_t] = 0$, $\operatorname{Var}(\varepsilon_t) = 1$; when $\mu_t = 0$, $a_t = r_t$):
   $$\sigma_t^2 = \omega + \alpha a_{t-1}^2 + \beta \sigma_{t-1}^2, \qquad \omega > 0,\; \alpha \ge 0,\; \beta \ge 0,\; \alpha + \beta < 1$$
   with unconditional variance $\bar{\sigma}^2 = \frac{\omega}{1 - \alpha - \beta}$ and conditional **variance** ($\sigma_t^2$) shock half-life $\tau_{1/2} = \frac{-\ln 2}{\ln(\alpha + \beta)}$. Unlike empirical power-law memory, GARCH(1,1) autocorrelation decays **exponentially** as $(\alpha + \beta)^\ell$.
4. **The Leverage Effect (Return-Volatility Asymmetry):** Negative equity returns are strongly correlated with *future* increases in volatility:
   $$\operatorname{Corr}(r_t, \sigma_{t+\ell}^2) < 0 \quad \text{for } \ell > 0$$
   Economically, falling equity value increases a firm's debt-to-equity leverage and triggers risk-off forced selling. Asymmetric models like **GJR-GARCH** or **EGARCH** add an indicator $\mathbb{I}(a_{t-1} < 0)$ to capture this asymmetry.`,
      keyFormulas: [
        {
          label: 'GARCH(1,1) Conditional Variance & Persistence',
          latex: String.raw`a_t = r_t - \mu_t = \sigma_t \varepsilon_t, \quad \sigma_t^2 = \omega + \alpha a_{t-1}^2 + \beta \sigma_{t-1}^2, \quad \bar{\sigma}^2 = \frac{\omega}{1 - \alpha - \beta}`,
          intuition: String.raw`Assumes $\mathbb{E}[\varepsilon_t]=0$, $\operatorname{Var}(\varepsilon_t)=1$, $\omega > 0$, $\alpha,\beta \ge 0$, and $\alpha+\beta < 1$ (for $\mu_t = 0$, $a_{t-1} = r_{t-1}$). Today is turbulent after a large demeaned shock ($\alpha$) or high prior variance ($\beta$); $\alpha+\beta \approx 0.97$ gives multi-week exponential decay.`,
        },
        {
          label: 'Student-t Excess Kurtosis',
          latex: String.raw`\kappa_{\text{ex}}(t_\nu) = \frac{6}{\nu - 4} \quad (\text{for } \nu > 4)`,
          intuition: 'Even before adding GARCH volatility clustering, Student-t innovations with nu = 5 yield excess kurtosis of 6; combined with GARCH, unconditional tails become even heavier.',
        },
        {
          label: 'Hill Tail-Index Estimator',
          latex: String.raw`\hat{\zeta}_{\text{Hill}} = \left(\frac{1}{k}\sum_{i=1}^{k} \ln\frac{|r|_{(i)}}{|r|_{(k+1)}}\right)^{-1}, \qquad |r|_{(1)} \ge |r|_{(2)} \ge \dots \ge |r|_{(k+1)} > 0`,
          intuition: 'Uses descending order statistics (the k largest magnitudes above threshold |r|_{(k+1)}, typically after demeaning) to estimate power-law exponent zeta; values near 3 warn that fourth moments may be unstable.',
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
    """Corr(a_t, a_{t+lag}^2) on demeaned returns: negative values indicate leverage."""
    a = r - np.mean(r)
    return float(np.corrcoef(a[:-lag], a[lag:] ** 2)[0, 1])

# Simulate zero-mean asymmetric GJR-GARCH(1,1) with unit-variance Student-t(6) shocks
# (n=5000 stabilizes noisy sample leverage correlations under heavy-tailed df=6 shocks)
rng = np.random.default_rng(42)
n = 5000
omega, alpha, gamma, beta = 2e-6, 0.04, 0.09, 0.88
r = np.empty(n)
sig2 = np.full(n, omega / (1.0 - alpha - 0.5 * gamma - beta))
z = rng.standard_t(df=6, size=n) * np.sqrt((6 - 2) / 6)  # unit variance
r[0] = np.sqrt(sig2[0]) * z[0]

for t in range(1, n):
    neg = 1.0 if r[t - 1] < 0.0 else 0.0
    sig2[t] = omega + (alpha + gamma * neg) * r[t - 1] ** 2 + beta * sig2[t - 1]
    r[t] = np.sqrt(sig2[t]) * z[t]

lev_1_5 = [leverage_corr(r, lag) for lag in range(1, 6)]
print("ACF(r)[1..5]  :", np.round(sample_acf(r, 5), 3))
print("ACF(|r|)[1..5]:", np.round(sample_acf(np.abs(r), 5), 3))
print(f"Leverage lag 1: {lev_1_5[0]:+.3f} (mean lags 1..5: {np.mean(lev_1_5):+.3f})")`,
        explanation:
          'Simulates a zero-mean GJR-GARCH(1,1) process (initializing r[0] from the stationary variance) with unit-variance Student-t(6) innovations over n = 5,000 bars and verifies near-zero linear ACF, persistent positive ACF(|r|), and clearly negative leverage correlation.',
      },
    },
    {
      id: 'm1-s4-microstructure-noise',
      title: '1.4 High-Frequency Microstructure: Bid-Ask Bounce & the Epps Effect',
      markdownAndMath: String.raw`Zooming in from daily closes to tick-by-tick transaction prices reveals a breakdown analogous to zooming below the mean free path in fluid mechanics: the continuum diffusion approximation breaks down into discrete **market microstructure**.

**1. Roll's Bid-Ask Bounce Model (1984):**
Suppose the latent "efficient" mid-price follows a random walk $m_t = m_{t-1} + u_t$ with $\operatorname{Var}(u_t) = \sigma_u^2$, but observed transaction prices bounce randomly between the bid and ask separated by spread $s$:

$$p_t = m_t + \frac{s}{2} q_t, \qquad q_t \in \{-1, +1\} \text{ i.i.d. with } \mathbb{P}(q_t = +1) = \mathbb{P}(q_t = -1) = \frac{1}{2}, \; q_t \perp u_{t'}$$

Then observed price changes $\Delta p_t = u_t + \frac{s}{2}(q_t - q_{t-1})$ have **negative first-order autocovariance** (since $\operatorname{Var}(q_t) = 1$):

$$\operatorname{Cov}(\Delta p_t, \Delta p_{t-1}) = -\frac{s^2}{4} \implies \hat{s}_{\text{Roll}} = 2\sqrt{-\operatorname{Cov}(\Delta p_t, \Delta p_{t-1})}$$

Moreover, naive **Realized Variance** $RV = \sum_{i=1}^M (\Delta p_i)^2$ becomes severely upward biased as sampling frequency $M \to \infty$, because the microstructure noise variance $2M\sigma_\eta^2 = M \cdot \frac{s^2}{2}$ (where $\eta_i = \frac{s}{2}q_i$ has variance $\sigma_\eta^2 = s^2/4$) diverges while the true integrated variance stays finite! (In dollar-price units, $\sigma_t$ is arithmetic dollar volatility and $s$ is the dollar spread; in log-price units $p_t = \ln P_t$, $\sigma_t$ is return volatility and $s$ is the relative spread.) This produces the classic **volatility signature plot**, where $RV$ explodes at 1-second sampling and stabilizes around 5-minute bars (or requires two-scale / realized kernel estimators).

**2. The Epps Effect (1979):**
Empirical correlations $\hat{\rho}_{ij}(\Delta t)$ between two stocks drop systematically toward zero as the sampling interval $\Delta t$ shrinks below a few minutes. Why? Asynchronous trading and finite information-propagation latency mean that when Stock A moves at $t$, Stock B's reaction arrives at $t + \tau$ ($\tau \sim 100\text{ ms}$ to $30\text{ s}$). Synchronous correlation misses this lead-lag cross-covariance; Hayashi-Yoshida estimators recover the true integrated covariance without artificial grid interpolation.`,
      keyFormulas: [
        {
          label: 'Roll Effective Spread Estimator',
          latex: String.raw`\hat{s}_{\text{Roll}} = 2\sqrt{\max\!\left(0, -\operatorname{Cov}(\Delta p_t, \Delta p_{t-1})\right)}`,
          intuition: 'Measures the hidden transaction cost purely from the negative lag-1 bounce in trade prices (dollar spread for raw prices, relative spread for log-prices), without needing order-book quotes.',
        },
        {
          label: 'Microstructure-Contaminated Realized Variance',
          latex: String.raw`\mathbb{E}\!\left[\sum_{i=1}^{M} (\Delta p_i)^2\right] = \mathbb{E}\!\left[\int_0^T \sigma_t^2\,dt\right] + 2M\sigma_\eta^2, \qquad \sigma_\eta^2 = \frac{s^2}{4}\text{ (Roll)}`,
          intuition: 'Assuming zero drift and i.i.d. noise eta_i with variance sigma_eta^2 (in matching log- or dollar-price units), sampling faster adds noise variance linearly in observation count M, creating a bias-variance trade-off.',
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
      prompt: String.raw`In a zero-mean stationary GARCH(1,1) model $r_t = \sigma_t \varepsilon_t$ ($\mathbb{E}[\varepsilon_t]=0, \operatorname{Var}(\varepsilon_t)=1$) with $\sigma_t^2 = \omega + \alpha r_{t-1}^2 + \beta \sigma_{t-1}^2$, $\omega = 2\times 10^{-6}$, $\alpha = 0.08$, and $\beta = 0.90$, what is the unconditional annualized volatility (assuming 252 trading days/year) and the approximate conditional variance shock half-life?`,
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
    repoPath: 'quantlab/core/stochastic.py',
    objective:
      'Implement `fit_student_t_tail` and `stylized_facts_report` matching the exact API of `quantlab/core/stochastic.py` (which holds the pre-built reference implementation; `quantlab/data/synthetic_market.py` contains the return generators). Replace the functions in `quantlab/core/stochastic.py` with your own code and run `TestDataAndStylizedFacts` (use `py -3` on Windows) to verify your implementation directly.',
    starterCode: `import numpy as np
from scipy import stats


def fit_student_t_tail(
    returns: np.ndarray,
    tail_fraction: float = 0.05,
) -> dict[str, float]:
    """Estimate Student-t MLE (nu, loc, scale) and mean-centered Hill tail indices."""
    r = np.asarray(returns, dtype=np.float64)
    r = r[np.isfinite(r)]
    # TODO 1: Fit Student-t MLE via stats.t.fit(r) -> (nu, loc, scale)
    # TODO 2: Implement guarded _hill(pos_vals) on descending order statistics
    #         k = min(max(5, int(np.floor(tail_fraction * pos_vals.size))), pos_vals.size - 1)
    #         Return nan when pos_vals.size < 10, threshold <= 0, or mean_log <= 0
    # TODO 3: Compute hill_alpha_upper, hill_alpha_lower, hill_alpha on centered = r - mean(r)
    raise NotImplementedError("Implement fit_student_t_tail matching quantlab/core/stochastic.py")


def stylized_facts_report(returns: np.ndarray, max_lag: int = 20) -> dict[str, object]:
    """Compute stylized-facts diagnostics matching quantlab.core.stochastic.stylized_facts_report."""
    # TODO: Return dict with keys:
    #   'n_obs', 'mean', 'std' (ddof=1), 'skewness' (bias=False),
    #   'excess_kurtosis' (Fisher, bias=False), 'student_t_nu', 'hill_alpha',
    #   'mean_ret_acf_1_10', 'mean_abs_acf_1_10', 'mean_leverage_1_5',
    #   'volatility_clustering', 'leverage'
    raise NotImplementedError("Implement stylized_facts_report matching quantlab/core/stochastic.py")
`,
    solutionCode: `import numpy as np
from scipy import stats


def excess_kurtosis(returns: np.ndarray) -> float:
    """Compute unbiased sample Fisher excess kurtosis (0 for Gaussian)."""
    return float(stats.kurtosis(np.asarray(returns, dtype=np.float64), fisher=True, bias=False))


def autocorrelation(x: np.ndarray, max_lag: int = 20) -> np.ndarray:
    """Sample autocorrelation for lags 1..max_lag."""
    arr = np.asarray(x, dtype=np.float64)
    xc = arr - np.mean(arr)
    denom = float(np.dot(xc, xc))
    if denom <= 0.0:
        return np.zeros(max_lag, dtype=np.float64)
    return np.array([float(np.dot(xc[:-lag], xc[lag:]) / denom) for lag in range(1, max_lag + 1)])


def fit_student_t_tail(
    returns: np.ndarray,
    tail_fraction: float = 0.05,
) -> dict[str, float]:
    """Estimate Student-t MLE and mean-centered Hill tail indices (with constant/zero guards)."""
    r = np.asarray(returns, dtype=np.float64)
    r = r[np.isfinite(r)]
    nu, loc, scale = stats.t.fit(r)

    def _hill(pos_vals: np.ndarray) -> float:
        pos_vals = pos_vals[pos_vals > 0.0]
        if pos_vals.size < 10:
            return float("nan")
        k = max(5, int(np.floor(tail_fraction * pos_vals.size)))
        k = min(k, pos_vals.size - 1)
        sorted_desc = np.sort(pos_vals)[::-1]
        threshold = sorted_desc[k]
        if threshold <= 0.0:
            return float("nan")
        mean_log = float(np.mean(np.log(sorted_desc[:k] / threshold)))
        return float(1.0 / mean_log) if mean_log > 0.0 else float("nan")

    centered = r - np.mean(r)
    return {
        "nu": float(nu),
        "loc": float(loc),
        "scale": float(scale),
        "hill_alpha_upper": _hill(centered[centered > 0.0]),
        "hill_alpha_lower": _hill(-centered[centered < 0.0]),
        "hill_alpha": _hill(np.abs(centered)),
    }


def leverage_effect(returns: np.ndarray, max_lag: int = 10) -> dict[str, object]:
    """Compute empirical leverage correlation L(tau) = Corr(r_t - mean, (r_{t+tau} - mean)^2)."""
    r = np.asarray(returns, dtype=np.float64)
    r_c = r - np.mean(r)
    r2 = r_c**2
    n = r.size
    lags = np.arange(1, max_lag + 1)
    corr_vals = np.empty(max_lag, dtype=np.float64)
    bouchaud_vals = np.empty(max_lag, dtype=np.float64)
    var2 = float(np.mean(r2)) ** 2
    for idx, lag in enumerate(lags):
        a, b = r_c[: n - lag], r2[lag:]
        sa, sb = np.std(a), np.std(b)
        corr_vals[idx] = float(np.mean((a - np.mean(a)) * (b - np.mean(b))) / (sa * sb)) if (sa > 0 and sb > 0) else 0.0
        bouchaud_vals[idx] = float(np.mean(a * b) / var2) if var2 > 0.0 else 0.0
    k = min(5, max_lag)
    return {
        "lags": lags,
        "leverage_corr": corr_vals,
        "bouchaud_leverage": bouchaud_vals,
        "mean_leverage_1_5": float(np.mean(corr_vals[:k])),
    }


def stylized_facts_report(returns: np.ndarray, max_lag: int = 20) -> dict[str, object]:
    """Compute stylized-facts diagnostics matching quantlab.core.stochastic.stylized_facts_report."""
    r = np.asarray(returns, dtype=np.float64)
    tail = fit_student_t_tail(r)
    ret_acf = autocorrelation(r, max_lag=max_lag)
    abs_acf = autocorrelation(np.abs(r), max_lag=max_lag)
    sq_acf = autocorrelation(r**2, max_lag=max_lag)
    k = min(10, max_lag)
    vc = {
        "lags": np.arange(1, max_lag + 1),
        "return_acf": ret_acf,
        "abs_return_acf": abs_acf,
        "sq_return_acf": sq_acf,
        "mean_ret_acf_1_10": float(np.mean(ret_acf[:k])),
        "mean_abs_acf_1_10": float(np.mean(abs_acf[:k])),
        "mean_sq_acf_1_10": float(np.mean(sq_acf[:k])),
    }
    lev = leverage_effect(r, max_lag=min(10, max_lag))
    return {
        "n_obs": int(r.size),
        "mean": float(np.mean(r)),
        "std": float(np.std(r, ddof=1)),
        "skewness": float(stats.skew(r, bias=False)),
        "excess_kurtosis": excess_kurtosis(r),
        "student_t_nu": tail["nu"],
        "hill_alpha": tail["hill_alpha"],
        "mean_ret_acf_1_10": vc["mean_ret_acf_1_10"],
        "mean_abs_acf_1_10": vc["mean_abs_acf_1_10"],
        "mean_leverage_1_5": lev["mean_leverage_1_5"],
        "volatility_clustering": vc,
        "leverage": lev,
    }


if __name__ == "__main__":
    from quantlab.data.synthetic_market import simulate_garch_student_t

    sim = simulate_garch_student_t(n_steps=3000, df=5.0, gamma=0.08, seed=42)
    rep = stylized_facts_report(sim["returns"])
    print(f"kurt={rep['excess_kurtosis']:.2f}, nu={rep['student_t_nu']:.2f}, hill={rep['hill_alpha']:.2f}, lev1_5={rep['mean_leverage_1_5']:+.4f}")
`,
    mathHintLatex: String.raw`\hat{\zeta}_{\text{Hill}} = \left[\frac{1}{k}\sum_{i=1}^{k}\ln\frac{a_{(i)}}{a_{(k+1)}}\right]^{-1},\; a_t = |r_t - \bar{r}|,\; a_{(1)} \ge \dots \ge a_{(k+1)} > 0, \quad L(\ell) = \operatorname{Corr}\!\left(r_t - \bar{r},\, (r_{t+\ell} - \bar{r})^2\right)`,
    verificationCommand: String.raw`python -m unittest quantlab.tests.test_projects.TestDataAndStylizedFacts -v`,
  },
};
