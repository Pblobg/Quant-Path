import type { CourseModule } from '../types/course';

export const module3: CourseModule = {
  id: 'module-3',
  number: 3,
  shortTitle: 'OU & Kalman Stat-Arb',
  title: 'Ornstein-Uhlenbeck Dynamics, Cointegration & State-Space Statistical Arbitrage',
  subtitle:
    'From the overdamped thermal harmonic oscillator to exact OU maximum likelihood, unit-root cointegration tests, and online Kalman filtering of drifting hedge ratios.',
  estimatedHours: 6,
  measureTag: 'P-Measure (Alpha)',
  simulatorId: 'ou-kalman',
  simulatorBrief: String.raw`Simulate drifting log-price equity pairs with an exact discrete-time OU spread ($s_t = e^{-\kappa} s_{t-1} + \eta_t$) and compare static OLS (frozen after $t = 120$) against a strictly causal 2D Linear Kalman Filter (Joseph-form covariance) tracking $\theta_t = [\alpha_t, \beta_t]^\top$. Adjust OU mean-reversion speed $\kappa$, true drift vol $\sigma_\beta$, Kalman process noise $Q$, entry threshold $\pm z$, transaction cost (bps), and an optional $t = 250$ regime-jump ($+0.08$) switch to inspect tracked $\hat{\beta}_t$, innovation $z$-scores, and compounded OOS net equity curves including daily $\hat{\beta}_t$ rebalancing costs (observation noise $R$ and exit threshold $z_{\text{exit}} = 0.25$ are held fixed).`,
  physicsBridge: {
    physicsConcept: 'Overdamped Harmonic Oscillator in a Thermal Bath & Optimal State Estimation',
    physicsEquationLatex: String.raw`\gamma \dot{x} = -k(x - x_0) + \sqrt{2\gamma k_B T}\,\eta(t) \implies dx_t = \kappa(\mu - x_t)\,dt + \sigma\,dW_t`,
    quantConcept: 'Mean-Reverting Cointegrated Spread & Online Kalman Hedge-Ratio Tracker',
    quantEquationLatex: String.raw`y_t = H_t \theta_t + v_t, \qquad \theta_t = \theta_{t-1} + w_t, \qquad H_t = [1,\; x_t], \quad \theta_t = [\alpha_t,\; \beta_t]^\top`,
    whereAnalogyBreaks: String.raw`A physical harmonic oscillator in a thermal bath is dissipative (exchanging energy with the bath), yet its spring constant $k$ and equilibrium $x_0$ are held fixed by an external potential and detailed balance. In equity pairs trading, the "restoring force" comes from shared economic fundamentals and arbitrage capital—which can permanently snap during M&A deals, earnings restatements, or structural regime shifts (cointegration breakdown). A spread that stops reverting has unbounded drawdown risk without stop-losses and state-space adaptation.`,
  },
  sections: [
    {
      id: 'm3-s1-ou-dynamics',
      title: '3.1 The Ornstein-Uhlenbeck Process: Exact Transition Density, Half-Life & MLE',
      markdownAndMath: String.raw`In statistical physics, the **Ornstein-Uhlenbeck (OU)** process describes either the velocity of a Brownian particle experiencing Stokes drag or the position of an overdamped particle trapped in a quadratic potential $U(x) = \frac{1}{2}\kappa(x - \mu)^2$:

$$dX_t = \kappa(\mu - X_t)\,dt + \sigma\,dW_t, \qquad \kappa > 0$$

Multiplying by the integrating factor $e^{\kappa t}$ yields the exact analytical solution:

$$X_{t+\Delta t} = \mu + (X_t - \mu)e^{-\kappa \Delta t} + \sigma \int_t^{t+\Delta t} e^{-\kappa(t+\Delta t - s)}\,dW_s$$

Because the stochastic integral is Gaussian, the exact discrete-time sampling of an OU process is an **exact AR(1) Gaussian autoregression**:

$$X_{t+1} = c + \phi X_t + \varepsilon_{t+1}, \qquad \varepsilon_{t+1} \sim \mathcal{N}(0, \sigma_\varepsilon^2)$$

with closed-form parameter mappings (for $\Delta t = 1$):

$$\phi = e^{-\kappa}, \qquad \kappa = -\ln \phi, \qquad \mu = \frac{c}{1 - \phi}, \qquad \sigma^2 = \sigma_\varepsilon^2 \frac{2\kappa}{1 - e^{-2\kappa}}$$

As $t \to \infty$, the process relaxes to the stationary Boltzmann distribution $X_\infty \sim \mathcal{N}\!\left(\mu,\; \sigma_{\text{eq}}^2\right)$ with equilibrium variance $\sigma_{\text{eq}}^2 = \frac{\sigma^2}{2\kappa}$ (a direct statement of the **Fluctuation-Dissipation Theorem**!).

For trading, the single most actionable metric is the **mean-reversion half-life**:

$$\tau_{1/2} = \frac{\ln 2}{\kappa} = \frac{-\ln 2}{\ln \phi}$$

Why does $\tau_{1/2}$ govern alpha viability? If $\tau_{1/2} = 0.2$ days, execution latency and bid-ask costs eat your edge; if $\tau_{1/2} = 200$ days, your capital sits locked up for years with only $\sim 1$ independent round-trip per year (terrible breadth!) and massive regime-break exposure. Classic daily equity statistical arbitrage targets half-lives in the sweet spot of **2 to 25 trading days**.`,
      keyFormulas: [
        {
          label: 'OU Half-Life & Fluctuation-Dissipation Equilibrium Variance',
          latex: String.raw`\tau_{1/2} = \frac{\ln 2}{\kappa}, \qquad \sigma_{\text{eq}}^2 = \frac{\sigma^2}{2\kappa}`,
          intuition: 'Half-life measures the expected holding horizon of a trade; equilibrium variance sets the z-score normalization denominator.',
        },
        {
          label: 'Exact Discrete AR(1) to Continuous OU Mapping',
          latex: String.raw`\hat{\kappa} = -\frac{\ln \hat{\phi}}{\Delta t}, \qquad \hat{\mu} = \frac{\hat{c}}{1 - \hat{\phi}}, \qquad \hat{\sigma} = \hat{\sigma}_\varepsilon \sqrt{\frac{-2\ln\hat{\phi}}{\Delta t\,(1 - \hat{\phi}^2)}}`,
          intuition: 'OLS regression of X_{t+1} on [1, X_t] IS the exact conditional Maximum Likelihood Estimator for discretely observed OU paths.',
        },
      ],
      pitfallCallout: {
        title: 'Kendall / Dickey-Fuller Finite-Sample Bias Makes Random Walks Look Mean-Reverting',
        body: String.raw`In finite samples of length $T$, the OLS estimator $\hat{\phi}$ of a **stationary** AR(1) process ($|\phi| < 1$, with intercept) has a notorious **downward bias** (Kendall / Marriott-Pope): $\mathbb{E}[\hat{\phi}] \approx \phi - \frac{1 + 3\phi}{T}$. At the unit-root boundary $\phi = 1$, that stationary expansion breaks down and the bias is **even stronger**: for a pure driftless random walk with estimated intercept, the Dickey-Fuller OLS bias is $\mathbb{E}[\hat{\phi}] \approx 1 - 5.3/T$ (asymptotically $-5.38/T$, not the naive extrapolated $1 - 4/T$). For $T = 100$ days, $\mathbb{E}[\hat{\phi}] \approx 0.947 \implies$ a fake half-life of **$\sim 13$ days**! Never trust $\hat{\kappa} > 0$ from OLS without a formal unit-root hypothesis test (ADF) or out-of-sample validation.`,
      },
      pythonSnippet: {
        title: 'Exact Ornstein-Uhlenbeck MLE Parameter & Half-Life Estimation',
        code: `import numpy as np

def fit_ou_mle(x: np.ndarray, dt: float = 1.0) -> dict[str, float]:
    """Exact conditional MLE of dX = kappa*(mu - X)dt + sigma*dW via AR(1) mapping."""
    x = np.asarray(x, dtype=float)
    if x.size < 3 or np.std(x[:-1]) <= 1e-12:
        raise ValueError("Input series must be non-constant with at least 3 observations.")
    x_prev, x_next = x[:-1], x[1:]
    A = np.column_stack([np.ones_like(x_prev), x_prev])
    c, phi = np.linalg.lstsq(A, x_next, rcond=None)[0]
    resid = x_next - (c + phi * x_prev)
    sig_eps2 = float(np.mean(resid**2))

    if not (0.0 < phi < 1.0):
        return {"kappa": 0.0, "mu": float(np.mean(x)), "sigma": np.nan, "half_life": np.inf}

    kappa = -np.log(phi) / dt
    mu = c / (1.0 - phi)
    sigma = np.sqrt(sig_eps2 * 2.0 * kappa / (1.0 - phi**2))
    half_life = np.log(2.0) / kappa
    return {"kappa": float(kappa), "mu": float(mu), "sigma": float(sigma), "half_life": float(half_life)}

# Simulate exact OU with half-life = 10 days
rng = np.random.default_rng(11)
kappa_true, mu_true, sig_true = np.log(2) / 10.0, 0.0, 0.05
phi_t = np.exp(-kappa_true)
se_t = sig_true * np.sqrt((1 - phi_t**2) / (2 * kappa_true))
x = np.zeros(1000)
for t in range(1, len(x)):
    x[t] = mu_true * (1 - phi_t) + phi_t * x[t - 1] + rng.normal(0.0, se_t)

print("OU MLE fit:", {k: round(v, 4) for k, v in fit_ou_mle(x).items()})`,
        explanation:
          'Demonstrates exact closed-form OU calibration via AR(1) least squares and verifies recovery of a 10-day half-life.',
      },
    },
    {
      id: 'm3-s2-cointegration-adf',
      title: '3.2 Cointegration vs. Correlation & the Augmented Dickey-Fuller Test',
      markdownAndMath: String.raw`A common misconception among newcomers is that **high return correlation** implies a good pairs trade. Correlation and cointegration measure fundamentally different properties:

- **Correlation** is a short-horizon co-movement statistic on **returns** ($\Delta y_t, \Delta x_t$). Two stocks can have $\operatorname{Corr}(\Delta y_t, \Delta x_t) = 0.95$ while their price spread $y_t - \beta x_t$ drifts apart forever if one stock has a slightly higher drift or unshared idiosyncratic shocks!
- **Cointegration (Engle & Granger, 1987)** is a long-horizon equilibrium property on **price levels** (usually log-prices $y_t = \ln P_{A,t}, x_t = \ln P_{B,t}$). Individually, $y_t$ and $x_t$ are non-stationary $I(1)$ random walks, yet there exists a linear combination (a **cointegrating vector** $[1, -\beta]$) whose spread is stationary $I(0)$:
  $$s_t = y_t - \alpha - \beta x_t \sim I(0)$$
  Physically, think of a drunk person walking randomly ($x_t$) holding a dog on a finite elastic leash ($y_t$): both wander unboundedly across the city ($I(1)$), yet their separation $s_t$ remains tethered ($I(0)$).

**Testing for Stationarity — Augmented Dickey-Fuller (ADF) Test:**
Rewrite an **$\text{AR}(p+1)$** model of the spread in difference form (so there are $p$ lagged differences; an $\text{AR}(p)$ process has $p - 1$ lagged differences):

$$\Delta s_t = c + \gamma s_{t-1} + \sum_{j=1}^{p} \delta_j \Delta s_{t-j} + \varepsilon_t$$

Under the driftless unit-root null hypothesis $H_0: \gamma = 0$ (with true drift $c = 0$), the usual OLS $t$-statistic $t_\gamma = \hat{\gamma}/\text{SE}(\hat{\gamma})$ does **NOT** follow a Student-$t$ or Gaussian distribution! Instead, it converges to the left-skewed **Dickey-Fuller functional of demeaned Brownian motion** $\tilde{W}_u = W_u - \int_0^1 W_r\,dr$:

$$t_\gamma \xrightarrow{d} \frac{\int_0^1 \tilde{W}_u\,dW_u}{\sqrt{\int_0^1 \tilde{W}_u^2\,du}}$$

Therefore, critical values are much stricter than $-1.96$: at the 5% significance level, the single-series Dickey-Fuller critical value (with constant, as implemented in *quantlab.core.cointegration_kalman.adf_test*) is $-2.86$, and for **Engle-Granger two-step residuals** (where $\beta$ was itself estimated by OLS to minimize spread variance!), the **MacKinnon critical value** is even stricter: approximately **$-3.34$**! For portfolios of $N > 2$ assets, the **Johansen trace/eigenvalue test** generalizes cointegration to find all $r < N$ stationary eigen-spreads simultaneously without arbitrarily picking a dependent variable $y_t$.`,
      keyFormulas: [
        {
          label: 'Augmented Dickey-Fuller Regression',
          latex: String.raw`\Delta s_t = c + \gamma s_{t-1} + \sum_{j=1}^{p}\delta_j \Delta s_{t-j} + \varepsilon_t, \qquad H_0: \gamma = 0 \text{ (AR}(p+1)\text{ unit root)}`,
          intuition: 'Rejecting the unit root requires a strongly negative t-statistic (below -2.86 for a known spread or -3.34 for Engle-Granger estimated residuals at 5%), proving a statistically genuine restoring force.',
        },
        {
          label: 'Total Least Squares (TLS / Orthogonal) Hedge Ratio',
          latex: String.raw`\hat{\beta}_{\text{OLS}} = \frac{\operatorname{Cov}(x, y)}{\operatorname{Var}(x)}, \qquad \text{Symmetry fix: SVD on } [x - \bar{x},\; y - \bar{y}]`,
          intuition: String.raw`For truly cointegrated $I(1)$ variables, OLS is super-consistent ($\mathcal{O}_p(T^{-1})$), so order asymmetry vanishes asymptotically; in finite samples, however, regressing $y$ on $x$ differs from $1/\hat{\beta}_{x|y}$, and TLS / Johansen treats both legs symmetrically.`,
        },
      ],
      pitfallCallout: {
        title: 'Multiple-Testing Trap When Scanning All N(N-1)/2 Stock Pairs',
        body: String.raw`If you run Engle-Granger ADF tests across all $\binom{500}{2} = 124{,}750$ pairs in the S&P 500 at $p < 0.05$, pure random walks will produce **over 6,200 false-positive "cointegrated" pairs**! Always restrict candidate pairs by economic sector / fundamental linkage first, apply Benjamini-Hochberg FDR or Bonferroni corrections, and verify stationarity strictly out-of-sample.`,
      },
      pythonSnippet: {
        title: 'Comparing Correlated Non-Cointegrated vs. Cointegrated Pairs with ADF',
        code: `import numpy as np

def adf_t_stat(s: np.ndarray, lags: int = 1) -> float:
    """Compute ADF t-statistic for gamma in ds_t = c + gamma*s_{t-1} + sum delta_j ds_{t-j}."""
    ds = np.diff(s)
    y = ds[lags:]
    s_lag = s[lags:-1]
    cols = [np.ones_like(y), s_lag]
    for j in range(1, lags + 1):
        cols.append(ds[lags - j : -j])
    X = np.column_stack(cols)
    coef, _, _, _ = np.linalg.lstsq(X, y, rcond=None)
    resid = y - X @ coef
    sigma2 = float(np.dot(resid, resid) / (len(y) - X.shape[1]))
    cov = sigma2 * np.linalg.inv(X.T @ X)
    return float(coef[1] / np.sqrt(cov[1, 1]))

rng = np.random.default_rng(21)
n = 500
common = np.cumsum(rng.normal(0.0, 0.015, size=n))
# Case 1: High return correlation, independent random-walk drifts (NOT cointegrated)
x1 = common + np.cumsum(rng.normal(0.0, 0.003, size=n))
y1 = common + np.cumsum(rng.normal(0.0005, 0.003, size=n))
# Case 2: Truly cointegrated (stationary OU spread)
ou = np.zeros(n)
for t in range(1, n):
    ou[t] = 0.90 * ou[t - 1] + rng.normal(0.0, 0.01)
y2 = 1.2 * x1 + ou

print(f"Case 1 corr={np.corrcoef(np.diff(x1), np.diff(y1))[0,1]:.3f}, ADF t={adf_t_stat(y1 - x1):.2f}")
print(f"Case 2 corr={np.corrcoef(np.diff(x1), np.diff(y2))[0,1]:.3f}, ADF t={adf_t_stat(y2 - 1.2*x1):.2f}")`,
        explanation:
          'Illustrates why 0.96+ return correlation fails the ADF test when spreads drift apart, whereas a true cointegrated pair produces a strongly negative ADF t-statistic.',
      },
    },
    {
      id: 'm3-s3-kalman-filter',
      title: '3.3 Online Linear Kalman Filter for Time-Varying Hedge Ratios',
      markdownAndMath: String.raw`Static OLS requires choosing an arbitrary rolling lookback window $W$ (e.g., 60 days). If $W$ is too short, $\hat{\beta}_t$ is noisy; if $W$ is too long, $\hat{\beta}_t$ lags behind structural changes and generates ghost jumps when an outlier rolls out of the window.

Physicists and aerospace engineers solved this problem in 1960 with the **Kalman Filter**—the exact Bayesian recursive estimator for linear-Gaussian state-space systems. We model the hidden intercept and hedge ratio $\theta_t = [\alpha_t, \beta_t]^\top$ as a slow random walk observed through the linear price relation:

$$\text{State Transition:} \qquad \theta_t = \theta_{t-1} + w_t, \qquad w_t \sim \mathcal{N}(0, Q)$$
$$\text{Observation Model:} \qquad y_t = H_t \theta_t + v_t, \qquad H_t = [1,\; x_t], \qquad v_t \sim \mathcal{N}(0, R)$$

At each time step $t$, before updating with $y_t$, the filter executes **Predict** then **Update**:

1. **Predict (Prior):**
   $$\hat{\theta}_{t|t-1} = \hat{\theta}_{t-1|t-1}, \qquad P_{t|t-1} = P_{t-1|t-1} + Q$$
2. **One-Step-Ahead Innovation (Your Trading Spread!):**
   $$e_t = y_t - H_t \hat{\theta}_{t|t-1}, \qquad S_t = H_t P_{t|t-1} H_t^\top + R$$
   Look at $e_t$ and $S_t$! Evaluated at close $t$ from $(x_t, y_t)$, the innovation $e_t$ uses only the strictly **prior** parameter estimate $\hat{\theta}_{t|t-1}$ formed from data through $t - 1$, and $S_t$ is its conditional variance under the observation model! Therefore, the **normalized innovation $z$-score**:
   $$z_t = \frac{e_t}{\sqrt{S_t}}$$
   gives a causally executable (at close $t$, earning $R_{t+1}$), volatility-adaptive trading signal without any rolling window. (Note that modeling $v_t$ as i.i.d. white noise is a convenient simplification: real cointegrated spreads are positively autocorrelated OU/AR(1) residuals, which gives $e_t$ multi-bar persistence.)
3. **Kalman Gain & Posterior Update:**
   $$K_t = P_{t|t-1} H_t^\top S_t^{-1}, \qquad \hat{\theta}_{t|t} = \hat{\theta}_{t|t-1} + K_t e_t, \qquad P_{t|t} = (I - K_t H_t) P_{t|t-1}$$

Here $Q$ is a **$2 \times 2$ process-noise covariance matrix** while $R$ is a **scalar** observation variance. For an isotropic parameterization $Q = q I_2$ (as in *quantlab*, where $q = \frac{\delta}{1-\delta}$), the scalar signal-to-noise ratio $q / R$ acts as an adaptability knob: small $q / R$ assumes a near-constant hedge ratio (long effective memory); larger $q / R$ adapts rapidly to drifting fundamentals. (When $x_t$ is unscaled, prefer diagonal $Q = \operatorname{diag}(q_\alpha, q_\beta)$ since $H_t Q H_t^\top = q_\alpha + x_t^2 q_\beta$.) Even better, calibrate $(Q, R)$ by maximizing the exact **Kalman prediction-error log-likelihood** $\mathcal{L}(Q,R) = -\frac{1}{2}\sum_t \left(\ln(2\pi S_t) + \frac{e_t^2}{S_t}\right)$ on the training split.`,
      keyFormulas: [
        {
          label: 'Kalman Innovation & Zero-Lookahead Trading z-Score',
          latex: String.raw`e_t = y_t - H_t \hat{\theta}_{t|t-1}, \qquad S_t = H_t P_{t|t-1} H_t^\top + R, \qquad z_t = \frac{e_t}{\sqrt{S_t}}`,
          intuition: 'Uses strictly prior state estimates so every trade signal is causally executable; S_t automatically widens when parameter uncertainty P is high.',
        },
        {
          label: 'Joseph-Form Covariance Update (Numerical Stability)',
          latex: String.raw`P_{t|t} = (I - K_t H_t) P_{t|t-1} (I - K_t H_t)^\top + K_t R K_t^\top`,
          intuition: 'Algebraically equivalent to (I - K H) P, but strictly preserves symmetry and positive-definiteness in floating-point arithmetic.',
        },
      ],
      pitfallCallout: {
        title: 'Do Not Over-Tune Q Relative to R So High That the Filter Absorbs the Spread!',
        body: String.raw`If you make the state transition noise $Q$ too large relative to $R$, the Kalman filter interprets every temporary mean-reverting mispricing as a permanent shift in $\alpha_t$ or $\beta_t$, chasing the spread! Posterior residuals $y_t - H_t\hat{\theta}_{t|t}$ collapse toward zero, prior innovations $e_t$ degenerate into noisy first-differences (with negative lag-1 autocorrelation), and $z_t = e_t/\sqrt{S_t} \to 0$ as $S_t \to \infty$, destroying mean-reversion alpha. For log-prices, typically $q \sim 10^{-6}\text{ to }10^{-4}$ relative to $R \sim 10^{-4}\text{ to }10^{-2}$, calibrated via out-of-sample likelihood or walk-forward CV.`,
      },
      pythonSnippet: {
        title: 'Online Linear Kalman Filter for Dynamic Pairs Hedge Ratio',
        code: `import numpy as np

def kalman_pairs_filter(y: np.ndarray, x: np.ndarray, q: float = 1e-4, r: float = 1e-2):
    """Track time-varying [alpha_t, beta_t] with Joseph-form covariance updates."""
    n = len(y)
    theta = np.zeros((n, 2))
    z_scores = np.zeros(n)
    innovations = np.zeros(n)

    state = np.array([0.0, 1.0])
    P = np.eye(2) * 1.0
    Q = np.eye(2) * q
    I2 = np.eye(2)

    for t in range(n):
        H = np.array([[1.0, x[t]]])
        P_pred = P + Q
        e = float(y[t] - (H @ state)[0])
        S = float((H @ P_pred @ H.T)[0, 0] + r)
        K = (P_pred @ H.T) / S  # shape (2, 1)

        state = state + (K[:, 0] * e)
        IKH = I2 - K @ H
        P = IKH @ P_pred @ IKH.T + (K @ K.T) * r

        theta[t] = state
        innovations[t] = e
        z_scores[t] = e / np.sqrt(S)

    return theta, innovations, z_scores

rng = np.random.default_rng(5)
t_grid = np.linspace(0, 1, 300)
beta_true = 1.0 + 0.4 * np.sin(2 * np.pi * t_grid)
x = np.cumsum(rng.normal(0, 0.02, size=300))
y = beta_true * x + rng.normal(0, 0.02, size=300)
theta_hat, _, z = kalman_pairs_filter(y, x, q=5e-4, r=4e-4)
print("Final true beta:", round(beta_true[-1], 3), "Kalman beta:", round(theta_hat[-1, 1], 3))`,
        explanation:
          'Implements a numerically stable Joseph-form Linear Kalman Filter that tracks a smoothly varying beta_t online while emitting causal innovation z-scores.',
      },
    },
    {
      id: 'm3-s4-stat-arb-execution',
      title: '3.4 Pairs Trading Execution, Beta-Neutrality, Costs & Regime Stop-Losses',
      markdownAndMath: String.raw`Turning a stationary spread or Kalman innovation $z_t$ into a real P-measure strategy requires translating log-price spreads into **executable, self-financing portfolio weights** and accounting for friction.

**1. Constructing a Beta/Spread-Neutral (Unit Gross Exposure) Trade:**
If the cointegrating relation is in **log-prices** $\ln P_{Y,t} \approx \alpha_t + \beta_t \ln P_{X,t}$, then for constant local $\beta_t$ a small spread move satisfies $\Delta s_t \approx \frac{\Delta P_Y}{P_{Y,t-1}} - \beta_t \frac{\Delta P_X}{P_{X,t-1}} = R_{Y,t} - \beta_t R_{X,t}$. Thus, holding dollar weights proportional to $(+1, -\beta_t)$—normalized to **unit gross exposure** ($|w_{Y,t}| + |w_{X,t}| = |u_t|$):

$$w_{Y,t} = \frac{u_t}{1 + |\beta_t|}, \qquad w_{X,t} = \frac{-u_t \beta_t}{1 + |\beta_t|}$$

where $u_t \in \{-1, 0, +1\}$ is the directional signal—tracks the cointegrated spread return without lookahead! **Crucial distinction:** these weights are **beta/spread-neutral**, *not* strictly **dollar-neutral** whenever $\beta_t \neq 1$, because net dollar exposure is $w_{Y,t} + w_{X,t} = \frac{u_t(1 - \beta_t)}{1 + |\beta_t|} \neq 0$ (strict dollar-neutrality holds only at $\beta_t = 1$, where $w_Y + w_X = 0$). Likewise, if the relation is fit on *raw prices* $P_Y \approx \alpha + \beta P_X$, holding shares proportional to $(1, -\beta)$ divided by gross notional $|P_Y| + |\beta P_X|$ normalizes **gross leverage** to $1$, *not* net dollar exposure (which equals $\frac{P_Y - \beta P_X}{|P_Y| + |\beta P_X|} \neq 0$ whenever $\alpha \neq 0$ or the spread is nonzero).

**2. Hysteresis (Entry/Exit Bands), Turnover Costs & Short-Borrow Carry:**
Entering at $|z_t| > z_{\text{in}}$ (e.g., $z_{\text{in}} = 2.0$) and exiting at $|z_t| \le z_{\text{out}}$ (e.g., $z_{\text{out}} = 0.5$) creates a **Schmitt trigger (hysteresis loop)** that prevents churning around a single threshold. Separate **one-time turnover costs** $c$ (half-spread + slippage + commission) from **daily short-borrow carry fees** $r_{\text{borrow}}\Delta t$ accrued on the short leg each bar held:

$$R_{\text{net},t} = w_{Y,t-1} R_{Y,t} + w_{X,t-1} R_{X,t} - c \left(|w_{Y,t} - w_{Y,t-1}| + |w_{X,t} - w_{X,t-1}|\right) - r_{\text{borrow}}\Delta t \left(\max(-w_{Y,t-1}, 0) + \max(-w_{X,t-1}, 0)\right)$$

Notice the strict timing subscript $w_{t-1}$ multiplying $R_t$ (and note that in exact accounting, $w_{t-1}$ drifts slightly intraday with leg returns before rebalancing at $t$).

**3. Stop-Loss & Regime-Break Defense:**
Because real equity spreads suffer structural breaks, institutional stat-arb books enforce three risk controls: (i) a **hard divergence stop with cooldown** (flatten if $|z_t| \ge z_{\text{stop}} = 4.5$, and block immediate re-entry until $|z_t| \le z_{\text{out}}$ or the spread crosses zero), (ii) a **time-stop** (exit if the spread has not reverted within $3\tau_{1/2}$), and (iii) **diversification across 50–500 orthogonal spreads** so that one M&A blowup cannot sink the fund.`,
      keyFormulas: [
        {
          label: 'Beta-Neutral Unit-Gross Weights & Net Return',
          latex: String.raw`w_{Y,t} = \frac{u_t}{1 + |\hat{\beta}_t|}, \quad w_{X,t} = \frac{-u_t \hat{\beta}_t}{1 + |\hat{\beta}_t|}, \quad R_{\text{net},t} = \mathbf{w}_{t-1}^\top \mathbf{R}_t - c\|\mathbf{w}_t - \mathbf{w}_{t-1}\|_1 - c_{\text{borrow},t}`,
          intuition: String.raw`Strict $\mathbf{w}_{t-1}$ timing eliminates lookahead; unit $L_1$ gross normalization bounds leverage (net exposure is $u_t(1-\hat{\beta}_t)/(1+|\hat{\beta}_t|)$, zero only when $\hat{\beta}_t=1$). Short-borrow fee $c_{\text{borrow},t}$ accrues daily on short notional.`,
        },
        {
          label: 'Breakeven Round-Trip Spread Condition',
          latex: String.raw`\Delta z_{\text{captured}} \cdot \sigma_{\text{spread}} > (1 + |\beta|)\,c_{\text{round-trip}} = 2(1 + |\beta|)\,c_{\text{one-way}}`,
          intuition: String.raw`Profit per $\$1$ gross capital is $\frac{\Delta z_{\text{captured}}\,\sigma_{\text{spread}}}{1 + |\beta|}$ against round-trip cost $c_{\text{round-trip}} = 2c_{\text{one-way}}$ (reducing to $2c_{\text{round-trip}}$ when $\beta = 1$). Expected captured move $\Delta z_{\text{captured}}\,\sigma_{\text{spread}}$ must beat both legs' friction plus holding borrow cost.`,
        },
      ],
      pitfallCallout: {
        title: 'Using Close-t Z-Score to Earn Close-t Return (Same-Bar Lookahead)',
        body: String.raw`If your signal $z_t$ is computed from closing prices $P_{Y,t}, P_{X,t}$, you **cannot** earn $R_t = P_t/P_{t-1} - 1$ on that bar—you enter at close $t$ (or next open) and earn $R_{t+1}$! In pairs trading, same-bar lookahead is especially lethal because an extreme close $P_{Y,t}$ simultaneously creates a huge negative $z_t$ and a huge positive mean-reversion move if accidentally aligned with the wrong bar, fabricating Sharpe 5+ illusions.`,
      },
      pythonSnippet: {
        title: 'Hysteresis Pairs Backtest with Stop-Loss Cooldown & Causal Cost Accounting',
        code: `import numpy as np

def backtest_zscore_pair(r_y: np.ndarray, r_x: np.ndarray, z: np.ndarray,
                         beta: np.ndarray, z_in: float = 2.0, z_out: float = 0.5,
                         z_stop: float = 4.5, cost_bps: float = 5.0,
                         borrow_ann_bps: float = 30.0) -> np.ndarray:
    """Strictly causal beta-neutral pairs backtest with stop-loss cooldown and borrow carry."""
    n = len(z)
    pos = np.zeros(n)  # +1 = long spread (long Y, short beta*X), -1 = short spread
    curr = 0.0
    stopped_side = 0.0  # blocks immediate re-entry after a stop-loss until reset
    for t in range(n):
        zt = z[t]
        if stopped_side != 0.0:
            if abs(zt) <= z_out or (stopped_side == 1.0 and zt >= 0.0) or (stopped_side == -1.0 and zt <= 0.0):
                stopped_side = 0.0
        if curr == 0.0:
            if stopped_side == 0.0 and abs(zt) < z_stop:
                if zt < -z_in:
                    curr = 1.0
                elif zt > z_in:
                    curr = -1.0
        else:
            if abs(zt) <= z_out or (curr == 1.0 and zt >= 0.0) or (curr == -1.0 and zt <= 0.0):
                curr = 0.0
            elif abs(zt) >= z_stop:
                stopped_side = curr
                curr = 0.0
        pos[t] = curr

    denom = 1.0 + np.abs(beta)
    w_y = pos / denom
    w_x = -pos * beta / denom

    # Causal shift: weights set at t-1 earn returns and accrue short-borrow carry over t-1 -> t
    w_y_prev = np.concatenate([[0.0], w_y[:-1]])
    w_x_prev = np.concatenate([[0.0], w_x[:-1]])
    turnover = np.abs(w_y - w_y_prev) + np.abs(w_x - w_x_prev)
    short_notional = np.maximum(-w_y_prev, 0.0) + np.maximum(-w_x_prev, 0.0)
    borrow_daily = (borrow_ann_bps * 1e-4) / 252.0
    gross = w_y_prev * r_y + w_x_prev * r_x
    return gross - (cost_bps * 1e-4) * turnover - borrow_daily * short_notional

# Smoke-test stop-loss cooldown: no immediate re-entry at z=-4.0 after stop at z=-5.0
z_demo = np.array([-2.5, -5.0, -4.0, -0.3, -2.5])
out = backtest_zscore_pair(np.zeros(5), np.zeros(5), z_demo, np.ones(5))
print("Net returns on zero-price cooldown demo (bps):", np.round(out * 1e4, 2))`,
        explanation:
          'Implements a hysteresis state machine with zero-crossing exit, stop-loss cooldown (preventing whipsaw re-entry until |z| <= z_out or zero crossing), unit L1 gross normalization, separate turnover vs. daily short-borrow carry costs, and explicit 1-bar causal lag.',
      },
    },
  ],
  quizzes: [
    {
      id: 'm3-q1',
      difficulty: 'Derivation',
      prompt: String.raw`You regress daily spread levels $s_{t+1} = c + \phi s_t + \varepsilon_{t+1}$ and obtain $\hat{\phi} = 0.933$ and residual std $\hat{\sigma}_\varepsilon = 0.02$. What is the implied Ornstein-Uhlenbeck mean-reversion half-life $\tau_{1/2}$ (in trading days)?`,
      options: [
        String.raw`$\tau_{1/2} \approx 5.0$ days`,
        String.raw`$\tau_{1/2} \approx 10.0$ days`,
        String.raw`$\tau_{1/2} \approx 14.9$ days`,
        String.raw`$\tau_{1/2} \approx 20.0$ days`,
      ],
      correctIndex: 1,
      explanation: String.raw`The continuous-time mean-reversion speed is $\kappa = -\ln(\phi) = -\ln(0.933) \approx 0.06935\text{ day}^{-1}$. The half-life is $\tau_{1/2} = \frac{\ln 2}{\kappa} = \frac{0.69315}{0.06935} \approx 10.0$ trading days.`,
    },
    {
      id: 'm3-q2',
      difficulty: 'Conceptual',
      prompt: String.raw`Why are the critical values for the Engle-Granger cointegration ADF test (e.g., $-3.34$ at $5\%$) substantially more negative than both standard normal ($-1.96$) and standard Dickey-Fuller ($-2.86$) critical values?`,
      options: [
        String.raw`Because financial returns have fat tails.`,
        String.raw`Because the null distribution is non-normal (Dickey-Fuller Brownian functional) AND the first-stage OLS hedge ratio $\hat{\beta}$ was specifically chosen to minimize the residual variance, biasing residuals to look artificially stationary.`,
        String.raw`Because cointegration uses log-prices instead of simple returns.`,
        String.raw`Because the ADF regression includes lagged differences $\Delta s_{t-j}$.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Two effects stack: first, under a unit root the $t$-statistic follows the skewed Dickey-Fuller distribution (shifting 5% from $-1.96$ to $-2.86$); second, estimating $\hat{\beta}$ by OLS minimizes $\sum (y_t - \hat{\alpha} - \hat{\beta} x_t)^2$, actively hunting for the most stationary-looking linear combination even among independent random walks, which pushes the 5% critical threshold further left to $\approx -3.34$ (MacKinnon).`,
    },
    {
      id: 'm3-q3',
      difficulty: 'QR Interview',
      prompt: String.raw`In the Online Linear Kalman Filter for pairs trading ($y_t = H_t \theta_t + v_t$, $\theta_t = \theta_{t-1} + w_t$), what happens to the Kalman gain $K_t$ and the trading signal $e_t$ in the limit $Q \to \infty$ (with fixed $R > 0$)?`,
      options: [
        String.raw`The filter stops updating $\hat{\theta}_t$, freezing at the initial guess.`,
        String.raw`The filter fits each new data point almost instantaneously ($H_t K_t \to 1$), absorbing true mean-reverting mispricings into $\hat{\theta}_t$ and destroying the mean-reversion alpha.`,
        String.raw`The innovation variance $S_t$ shrinks to zero.`,
        String.raw`The filter reduces to static full-sample OLS.`,
      ],
      correctIndex: 1,
      explanation: String.raw`When $Q \gg R$, $P_{t|t-1}$ becomes huge relative to $R$, so $H_t K_t = \frac{H_t P_{t|t-1} H_t^\top}{H_t P_{t|t-1} H_t^\top + R} \to 1$. The filter believes every spread deviation is a permanent shift in the hidden state $\theta_t$ rather than temporary noise $v_t$, chasing the spread instead of fading it.`,
    },
    {
      id: 'm3-q4',
      difficulty: 'Derivation',
      prompt: String.raw`For a stationary OU process $dX_t = \kappa(\mu - X_t)\,dt + \sigma\,dW_t$, what is the lag-$\tau$ autocorrelation $\operatorname{Corr}(X_t, X_{t+\tau})$?`,
      options: [
        String.raw`$e^{-\kappa \tau}$`,
        String.raw`$e^{-2\kappa \tau}$`,
        String.raw`$1 - e^{-\kappa \tau}$`,
        String.raw`$\frac{\sigma^2}{2\kappa} e^{-\kappa \tau}$`,
      ],
      correctIndex: 0,
      explanation: String.raw`From $X_{t+\tau} - \mu = e^{-\kappa \tau}(X_t - \mu) + \text{independent noise}$, we have $\operatorname{Cov}(X_t, X_{t+\tau}) = e^{-\kappa\tau}\operatorname{Var}(X_t)$. Dividing by $\operatorname{Var}(X_t) = \sigma^2/(2\kappa)$ yields $\operatorname{Corr}(X_t, X_{t+\tau}) = e^{-\kappa\tau}$.`,
    },
  ],
  codeLab: {
    id: 'm3-lab-kalman-stat-arb',
    title: 'Implement Exact OU MLE & 2D Kalman Hedge Filter (Exercises 2.1 & 2.3)',
    repoPath: 'quantlab/projects/p2_ou_kalman_stat_arb/exercises.py',
    objective:
      'Complete `calibrate_ou_mle` (Exercise 2.1, noting `theta` denotes the OU long-run mean in `quantlab`) and `track_kalman_hedge_ratio(x, y, delta=1e-4, obs_var=1.0)` (Exercise 2.3 — note `(x, y)` argument order!) in `quantlab/projects/p2_ou_kalman_stat_arb/exercises.py`. Pre-built library equivalents live in `quantlab/core/cointegration_kalman.py` (`fit_ou_mle` and `kalman_hedge_ratio`, verified by `python -m unittest quantlab.tests.test_projects.TestProject2OUAndKalman -v`). The verification command below directly compares your `exercises.py` implementation against `solutions.py` (use `py -3` on Windows).',
    starterCode: `import numpy as np


def calibrate_ou_mle(series: np.ndarray, dt: float = 1.0 / 252.0) -> dict[str, float]:
    """Exercise 2.1: Exact discrete-time conditional MLE of dX = kappa*(theta - X)dt + sigma*dW."""
    # TODO 1: Validate 1D array with >= 5 observations and non-zero variance (reject constant series!)
    # TODO 2: Fit AR(1) X_{t+1} = c + phi * X_t + eps_t and var_eps = sum(resid**2) / n
    # TODO 3: If 0 < phi < 1, map phi -> kappa = -ln(phi)/dt, theta = c/(1-phi),
    #         sigma = sqrt(var_eps * 2*kappa / (1 - phi**2)), half_life = ln(2)/kappa,
    #         sigma_eq = sigma / sqrt(2*kappa); return exact dict keys matching fit_ou_mle
    raise NotImplementedError("Exercise 2.1: Implement exact OU MLE calibration.")


def track_kalman_hedge_ratio(
    x: np.ndarray,
    y: np.ndarray,
    delta: float = 1e-4,
    obs_var: float = 1.0,
) -> dict[str, np.ndarray]:
    """Exercise 2.3: Online 2D Linear Kalman Filter for y_t = alpha_t + beta_t * x_t + v_t.

    Note argument order (x, y) matching quantlab.core.cointegration_kalman.kalman_hedge_ratio,
    with Q = (delta / (1 - delta)) * I_2, initial_state = [0, 0], initial_cov = 10 * I_2.
    """
    # TODO: Implement predict/innovation/Joseph-update loop and return dict with keys
    #       'alpha', 'beta', 'y_pred', 'innovation', 'innovation_var', 'z_score', 'state_cov'
    raise NotImplementedError("Exercise 2.3: Implement 2D Linear Kalman Filter.")
`,
    solutionCode: `import numpy as np


def calibrate_ou_mle(series: np.ndarray, dt: float = 1.0 / 252.0) -> dict[str, float]:
    """Exercise 2.1: Exact discrete-time conditional MLE of dX = kappa*(theta - X)dt + sigma*dW."""
    x = np.asarray(series, dtype=np.float64)
    if x.ndim != 1 or x.size < 5:
        raise ValueError("'series' must be a 1D array with at least 5 observations.")

    x_prev, x_next = x[:-1], x[1:]
    n = x_prev.size
    sx, sy = float(np.sum(x_prev)), float(np.sum(x_next))
    sxx, sxy = float(np.dot(x_prev, x_prev)), float(np.dot(x_prev, x_next))
    denom = n * sxx - sx * sx
    if denom <= 0.0:
        raise ValueError("Constant series cannot be calibrated to an OU process.")

    phi = (n * sxy - sx * sy) / denom
    c = (sy - phi * sx) / n
    resid = x_next - (c + phi * x_prev)
    var_eps = float(np.dot(resid, resid) / n)

    if 0.0 < phi < 1.0:
        kappa = float(-np.log(phi) / dt)
        theta = float(c / (1.0 - phi))
        sigma = float(np.sqrt(max(var_eps, 1e-18) * 2.0 * kappa / (1.0 - phi**2)))
        half_life = float(np.log(2.0) / kappa)
        sigma_eq = float(sigma / np.sqrt(2.0 * kappa))
    else:
        kappa = float("nan")
        theta = float(np.mean(x))
        sigma = float(np.sqrt(max(var_eps, 0.0) / dt))
        half_life = float("inf")
        sigma_eq = float("inf")

    ll = float(-0.5 * n * (np.log(2.0 * np.pi * max(var_eps, 1e-18)) + 1.0))
    return {
        "kappa": kappa,
        "theta": theta,
        "sigma": sigma,
        "half_life": half_life,
        "phi": float(phi),
        "intercept": float(c),
        "sigma_eq": sigma_eq,
        "log_likelihood": ll,
    }


def track_kalman_hedge_ratio(
    x: np.ndarray,
    y: np.ndarray,
    delta: float = 1e-4,
    obs_var: float = 1.0,
) -> dict[str, np.ndarray]:
    """Exercise 2.3: Online 2D Linear Kalman Filter matching kalman_hedge_ratio(x, y, ...)."""
    x_arr = np.asarray(x, dtype=np.float64)
    y_arr = np.asarray(y, dtype=np.float64)
    n = x_arr.size
    if y_arr.size != n:
        raise ValueError("'x' and 'y' must have equal length.")

    q_val = delta / (1.0 - delta)
    Q_mat = np.array([[q_val, 0.0], [0.0, q_val]], dtype=np.float64)
    R = float(obs_var)
    state = np.zeros(2, dtype=np.float64)
    P = np.eye(2, dtype=np.float64) * 10.0
    eye2 = np.eye(2, dtype=np.float64)

    alpha = np.empty(n, dtype=np.float64)
    beta = np.empty(n, dtype=np.float64)
    y_pred = np.empty(n, dtype=np.float64)
    innovation = np.empty(n, dtype=np.float64)
    innovation_var = np.empty(n, dtype=np.float64)
    z_score = np.empty(n, dtype=np.float64)
    state_cov = np.empty((n, 2, 2), dtype=np.float64)

    for t in range(n):
        P_pred = P + Q_mat
        H = np.array([1.0, x_arr[t]], dtype=np.float64)
        pred_y = float(H @ state)
        e_t = float(y_arr[t] - pred_y)
        F_t = float(H @ P_pred @ H + R)

        K = (P_pred @ H) / F_t
        state = state + K * e_t
        I_KH = eye2 - np.outer(K, H)
        P = I_KH @ P_pred @ I_KH.T + R * np.outer(K, K)

        alpha[t] = state[0]
        beta[t] = state[1]
        y_pred[t] = pred_y
        innovation[t] = e_t
        innovation_var[t] = F_t
        z_score[t] = e_t / np.sqrt(max(F_t, 1e-18))
        state_cov[t] = P

    return {
        "alpha": alpha,
        "beta": beta,
        "y_pred": y_pred,
        "innovation": innovation,
        "innovation_var": innovation_var,
        "z_score": z_score,
        "state_cov": state_cov,
    }


if __name__ == "__main__":
    from quantlab.data.synthetic_market import simulate_cointegrated_pair, simulate_ou_process

    _, ou = simulate_ou_process(kappa=16.0, theta=3.0, sigma=1.1, T=4.0, n_steps=1008, seed=42)
    fit = calibrate_ou_mle(ou[0], dt=1.0 / 252.0)
    df = simulate_cointegrated_pair(n_steps=200, seed=42)
    kf = track_kalman_hedge_ratio(df["x"].to_numpy(), df["y"].to_numpy(), delta=5e-6, obs_var=10.0)
    print(f"OU kappa={fit['kappa']:.2f}, hl_days={fit['half_life']*252:.1f}, final_beta={kf['beta'][-1]:.3f}")
`,
    mathHintLatex: String.raw`Q = \frac{\delta}{1 - \delta} I_2, \quad S_t = H_t (P_{t-1|t-1} + Q) H_t^\top + R, \quad K_t = (P_{t-1|t-1} + Q) H_t^\top S_t^{-1}, \quad z_t = \frac{y_t - H_t \hat{\theta}_{t|t-1}}{\sqrt{S_t}}`,
    verificationCommand: String.raw`python -c "import numpy as np; from quantlab.data.synthetic_market import simulate_ou_process, simulate_cointegrated_pair; from quantlab.projects.p2_ou_kalman_stat_arb import exercises as ex, solutions as sol; _, ou = simulate_ou_process(n_steps=400, seed=42); assert np.isclose(ex.calibrate_ou_mle(ou[0])['kappa'], sol.calibrate_ou_mle(ou[0])['kappa'], atol=1e-10); df = simulate_cointegrated_pair(n_steps=200, seed=42); a, b = ex.track_kalman_hedge_ratio(df['x'], df['y'], delta=5e-6, obs_var=10.0), sol.track_kalman_hedge_ratio(df['x'], df['y'], delta=5e-6, obs_var=10.0); assert np.allclose(a['beta'], b['beta'], atol=1e-10); print('PASS: OU & Kalman match reference')"`,
  },
};
