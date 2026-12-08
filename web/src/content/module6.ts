import type { CourseModule } from '../types/course';

export const module6: CourseModule = {
  id: 'module-6',
  number: 6,
  shortTitle: 'Execution & QR Career',
  title: 'Market Impact, Optimal Execution (Variational Calculus) & Breaking into Quant Research',
  subtitle:
    'Limit order book physics, Kyle’s lambda and the square-root impact law, Euler-Lagrange derivation of Almgren-Chriss optimal execution, turnover-penalized optimization, and the Physics-to-QR career roadmap.',
  estimatedHours: 5,
  measureTag: 'Execution & Career',
  simulatorId: 'almgren-chriss',
  simulatorBrief: String.raw`Explore the exact Euler-Lagrange solution to the continuous-time Almgren-Chriss liquidation problem $x^*(t) = X\,\frac{\sinh(\kappa(T-t))}{\sinh(\kappa T)}$ (computed with overflow-safe exponentials and small-$\kappa T$ Taylor expansions). Vary risk aversion $\lambda$, daily volatility $\sigma$, temporary impact $\eta$, permanent impact $\gamma$, order size $X$ (thousands of shares), and horizon $T$ (days) to inspect inventory $x^*(t)/X$, normalized trading rate $v(t)$ vs. TWAP, exact liquidation half-life ($x(t^*) = 0.5 X$), and the Mean-Variance Efficient Execution Frontier (Expected Implementation Shortfall vs. Execution Std in bps).`,
  physicsBridge: {
    physicsConcept: 'Principle of Least Action & Euler-Lagrange Variational Mechanics',
    physicsEquationLatex: String.raw`\delta \mathcal{J}[x] = \delta \int_0^T L(x, \dot{x})\,dt = 0 \implies \frac{d}{dt}\left(\frac{\partial L}{\partial \dot{x}}\right) - \frac{\partial L}{\partial x} = 0`,
    quantConcept: 'Almgren-Chriss Optimal Liquidation & Mean-Variance Execution Frontier',
    quantEquationLatex: String.raw`\ddot{x}(t) - \kappa^2 x(t) = 0, \qquad \kappa = \sqrt{\frac{\lambda \sigma^2}{\eta}}, \qquad x^*(t) = X\frac{\sinh(\kappa(T - t))}{\sinh(\kappa T)}`,
    whereAnalogyBreaks: String.raw`Almgren-Chriss assumes constant linear temporary impact $\eta v_t$ and constant volatility $\sigma$. Real limit order books exhibit **concave square-root impact** ($\Delta P \propto \sigma\sqrt{Q/V}$), intraday U-shaped volume and volatility curves (requiring VWAP volume-clock rescaling), transient power-law impact decay (Propagator models), and predatory HFT order-flow detection when child slices are too predictable.`,
  },
  sections: [
    {
      id: 'm6-s1-lob-impact-physics',
      title: '6.1 Limit Order Book Dynamics, Order Flow Imbalance & the Square-Root Impact Law',
      markdownAndMath: String.raw`Every paper backtest assumes you are an infinitesimal test particle that observes prices without perturbing the market. At institutional scale (USD 10M–10B AUM), **your own order moves the price against you**—a direct market analogue of measurement back-action in physics.

A modern exchange runs a **Continuous Limit Order Book (LOB)**: a double queue of resting passive limit buy orders (bids) and limit sell orders (asks), matched by price-time priority. Aggressive **market orders** consume liquidity from the opposite queue and push the mid-price.

**1. Order Flow Imbalance (OFI — Cont, Kukanov & Stoikov, 2014):**
Over short intervals $\Delta t$, mid-price changes are remarkably linear in the net imbalance between bid liquidity additions/cancellations and ask liquidity additions/cancellations:

$$\Delta P_t \approx \beta_{\text{OFI}} \cdot \text{OFI}_t + \varepsilon_t$$

**2. Kyle's Lambda (1985) — Adverse Selection & Permanent Impact:**
Why do market makers widen spreads and move quotes when a large buyer arrives? Because of **adverse selection** (asymmetric information): an informed trader buys aggressively when fair value is higher than the current ask. In Albert Kyle's seminal equilibrium model, the linear price impact per unit signed order flow $Q$ is:

$$\lambda_{\text{Kyle}} = \frac{\sigma_v}{2\sigma_u}$$

where $\sigma_v$ is fundamental asset uncertainty (informed trader edge) and $\sigma_u$ is uninformed noise-trader volume. Notice the intuition: **higher fundamental uncertainty or lower noise volume forces market makers to charge steeper price impact**.

**3. The Universal Square-Root Law of Meta-Order Impact:**
Across equities, futures, FX, and crypto, empirically executing a large parent **meta-order** of total size $Q$ shares over a day with average daily volume $V$ and daily volatility $\sigma$ moves the price by a remarkably universal **concave square-root law** (Tóth, Bouchaud, Farmer):

$$\frac{\Delta P(Q)}{P_0} \approx Y \cdot \sigma \cdot \left(\frac{Q}{V}\right)^{\delta}, \qquad \delta \approx 0.5, \quad Y \in [0.4,\; 0.9]$$

Notice the physics: impact does **not** scale linearly with $Q$! Why? Because the latent order book liquidity density $L(p)$ vanishes linearly at the current mid-price ($L(p) \propto |p - p_0|$), so integrating liquidity to fill $Q = \int_0^{\Delta P} c\,u\,du = \frac{1}{2}c(\Delta P)^2$ immediately yields $\Delta P \propto \sqrt{Q}$! After the meta-order finishes, price partially **reverts** (typically by $\sim 1/3$ to $1/2$), separating **temporary impact** from **permanent impact**.`,
      keyFormulas: [
        {
          label: 'Universal Square-Root Meta-Order Impact Law',
          latex: String.raw`\frac{\mathbb{E}[\Delta P(Q)]}{P_0} \approx Y \cdot \sigma_{\text{daily}} \cdot \sqrt{\frac{Q}{\text{ADV}}}, \qquad Y \approx 0.6`,
          intuition: 'Executing 1% of daily volume in a 2%-daily-vol stock costs roughly 0.6 * 200 bps * 0.1 = 12 bps of market impact—completely dwarfing a 1 bps commission!',
        },
        {
          label: 'Kyle Adverse-Selection Impact Coefficient',
          latex: String.raw`\Delta P_t = \lambda_{\text{Kyle}}\, Q_t, \qquad \lambda_{\text{Kyle}} = \frac{\sigma_v}{2\sigma_u}`,
          intuition: 'Market impact is the rational Bayesian price update of market makers protecting themselves against informed order flow.',
        },
      ],
      pitfallCallout: {
        title: 'Strategy Capacity Is Bounded by Square-Root Impact, Not Commissions',
        body: String.raw`A high-turnover signal that makes 15 bps gross per trade looks fabulous at USD 1M AUM (zero impact). Scale it to USD 500M AUM and your daily participation rate $Q/\text{ADV}$ jumps $500\times$, pushing impact by $\sqrt{500} \approx 22\times$ and wiping out 100% of your net alpha! Every institutional quant proposal must include an explicit **capacity curve** (Net Sharpe vs. AUM).`,
      },
      pythonSnippet: {
        title: 'Estimating Meta-Order Impact & Alpha Capacity Decay Across AUM',
        code: `import numpy as np

def square_root_impact_bps(order_usd: float, adv_usd: float, daily_vol: float, Y: float = 0.6) -> float:
    """Expected implementation shortfall in bps under the square-root law.
    Note: integrating peak impact Y_peak * sigma * sqrt(q/V) from 0 to Q adds a 2/3 prefactor,
    absorbed here into the average-fill IS coefficient Y = (2/3) * Y_peak ~ 0.6.
    """
    pov = max(order_usd, 0.0) / adv_usd
    return float(1e4 * Y * daily_vol * np.sqrt(pov))

# Alpha earns 20 bps gross per rebalance across 100 stocks (each $50M ADV, 2% daily vol)
# 15% daily ONE-WAY turnover => 30% (2 x 15%) total TWO-WAY traded notional across buys + sells
gross_edge_bps = 20.0
half_spread_bps = 2.0
for aum_m in [10, 50, 200, 1000, 3000]:
    order_per_stock = (2.0 * aum_m * 1e6 * 0.15) / 100.0
    imp = square_root_impact_bps(order_per_stock, adv_usd=50e6, daily_vol=0.02)
    net_bps = gross_edge_bps - half_spread_bps - imp
    print(f"AUM=\${aum_m:4d}M -> POV={100*order_per_stock/50e6:5.2f}% | Impact={imp:5.1f} bps | Net={net_bps:+5.1f} bps")`,
        explanation:
          'Computes how square-root market impact progressively erodes a 20 bps gross alpha as strategy AUM scales from $10M to $3B.',
      },
    },
    {
      id: 'm6-s2-almgren-chriss',
      title: '6.2 Variational Calculus in Finance: Exact Euler-Lagrange Derivation of Almgren-Chriss',
      markdownAndMath: String.raw`Suppose you must liquidate $X$ shares over horizon $T$ (with boundary conditions $x(0) = X$ and $x(T) = 0$, trading velocity $v(t) = -\dot{x}(t) \ge 0$). Trade too fast and you suffer huge **temporary market impact**; trade too slowly and you sit exposed to **inventory price volatility** $\sigma^2 x(t)^2$.

Almgren and Chriss (2000) formulated this trade-off directly as a **calculus of variations** problem—literally identical to finding the classical trajectory of a particle in an inverted harmonic potential!

Under linear permanent impact $\gamma v(t)$ and linear temporary impact $\eta v(t)$, the price evolves as $dS_t = -\gamma v_t\,dt + \sigma\,dW_t$, and execution happens at $\tilde{S}_t = S_t - \eta v_t$. Integrating by parts over $[0, T]$, the expected **Implementation Shortfall** (cost relative to arrival price $S_0$) and its variance are:

$$\mathbb{E}[\text{IS}] = \underbrace{\frac{1}{2}\gamma X^2}_{\text{path-independent!}} + \int_0^T \eta\,\dot{x}(t)^2\,dt, \qquad \operatorname{Var}(\text{IS}) = \int_0^T \sigma^2 x(t)^2\,dt$$

Notice two remarkable facts:
1. Under constant linear permanent impact $\gamma$, the total permanent impact cost $\frac{1}{2}\gamma X^2$ depends **only on the boundary conditions** $x(0)=X, x(T)=0$—not on the trading trajectory!
2. Minimizing the mean-variance utility functional $\mathcal{J}[x] = \mathbb{E}[\text{IS}] + \lambda \operatorname{Var}(\text{IS})$ defines the exact **Execution Lagrangian**:

$$L(x, \dot{x}) = \eta\,\dot{x}^2 + \lambda \sigma^2 x^2$$

Applying the **Euler-Lagrange equation** $\frac{d}{dt}\left(\frac{\partial L}{\partial \dot{x}}\right) - \frac{\partial L}{\partial x} = 0$ immediately yields:

$$2\eta\,\ddot{x}(t) - 2\lambda\sigma^2 x(t) = 0 \implies \ddot{x}(t) - \kappa^2 x(t) = 0, \qquad \kappa = \sqrt{\frac{\lambda \sigma^2}{\eta}}$$

Imposing $x(0) = X$ and $x(T) = 0$ gives the celebrated **Almgren-Chriss optimal liquidation trajectory**:

$$x^*(t) = X\,\frac{\sinh\!\big(\kappa(T - t)\big)}{\sinh(\kappa T)}$$

Examine the two physical limits of the **urgency parameter** $\kappa = \sqrt{\lambda\sigma^2 / \eta}$ (units of inverse time, defining the characteristic **$e$-folding time** $\tau_{\text{exec}} = 1/\kappa$; true exponential half-life is $\tau_{1/2} = \ln(2)/\kappa$):
- **Risk-Neutral Limit ($\lambda \to 0 \implies \kappa T \to 0$):** Using $\sinh(u) \approx u$, $x^*(t) \to X(1 - t/T)$—uniform constant-velocity **TWAP** (Time-Weighted Average Price)!
- **High-Urgency Limit ($\kappa T \gg 1$):** $x^*(t) \approx X e^{-\kappa t}$—exponentially front-loaded liquidation that sheds inventory risk rapidly in the first few $\tau_{\text{exec}}$ intervals before tapering off smoothly.`,
      keyFormulas: [
        {
          label: 'Almgren-Chriss Execution Lagrangian & Euler-Lagrange ODE',
          latex: String.raw`L(x, \dot{x}) = \eta\,\dot{x}^2 + \lambda \sigma^2 x^2 \implies \ddot{x} - \kappa^2 x = 0, \quad \kappa = \sqrt{\frac{\lambda\sigma^2}{\eta}}`,
          intuition: 'Identical in form to a Euclidean harmonic oscillator (Wick-rotated mechanics), where kinetic energy is temporary impact and potential energy is inventory variance.',
        },
        {
          label: 'Optimal Almgren-Chriss Trajectory & Characteristic e-Folding Time',
          latex: String.raw`x^*(t) = X\,\frac{\sinh(\kappa(T - t))}{\sinh(\kappa T)}, \qquad \tau_{\text{exec}} = \frac{1}{\kappa} = \sqrt{\frac{\eta}{\lambda\sigma^2}} \quad \left(\tau_{1/2} = \frac{\ln 2}{\kappa}\right)`,
          intuition: 'Sweeping lambda from 0 to infinity traces the exact Pareto-optimal Efficient Frontier of execution cost vs. execution risk.',
        },
      ],
      pitfallCallout: {
        title: 'Adding Short-Term Alpha Drift Breaks TWAP Symmetry',
        body: String.raw`If you possess a short-term alpha forecast $\alpha(t)$ predicting that the stock will *drop* while you are selling ($\dot{S} = \alpha < 0$), the Lagrangian acquires a linear potential term $-\alpha x(t)$, adding a particular solution that **accelerates** your selling even at $\lambda = 0$! Conversely, if your alpha predicts a bounce, optimal execution delays liquidation. This is the mathematical foundation of **alpha-aware execution engines** at modern multi-strategy funds.`,
      },
      pythonSnippet: {
        title: 'Computing the Exact Almgren-Chriss Trajectory & Mean-Variance Frontier',
        code: `import numpy as np

def almgren_chriss_schedule(X: float, T: float, n_steps: int,
                            sigma: float, eta: float, lam: float):
    """Return time grid, inventory x(t), expected temporary cost, and variance."""
    t = np.linspace(0.0, T, n_steps + 1)
    kappa = np.sqrt(lam * sigma**2 / eta)
    if kappa * T < 1e-6:
        x = X * (1.0 - t / T)
    else:
        # Overflow-safe identity for sinh(kappa*(T - t)) / sinh(kappa*T) (safe for kappa*T > 710)
        x = X * np.exp(-kappa * t) * (-np.expm1(-2.0 * kappa * (T - t))) / (-np.expm1(-2.0 * kappa * T))
    dt = T / n_steps
    trades = -np.diff(x)
    exp_temp_cost = float(eta * np.sum((trades / dt) ** 2) * dt)
    variance = float(sigma**2 * np.sum(x[:-1] ** 2) * dt)
    return t, x, exp_temp_cost, variance

for lam in [0.0, 1e-6, 1e-5, 1e-4]:
    _, x, cost, var = almgren_chriss_schedule(
        X=100_000, T=1.0, n_steps=20, sigma=0.30, eta=2.5e-6, lam=lam
    )
    print(f"lam={lam:7.1e} -> x(T/2)={x[10]:7.0f} | E[Cost]=\${cost:8.0f} | Std=\${np.sqrt(var):8.0f}")`,
        explanation:
          'Evaluates the closed-form sinh liquidation trajectory across four risk-aversion regimes, tracing the transition from TWAP (50% remaining at T/2) to aggressively front-loaded execution.',
      },
    },
    {
      id: 'm6-s3-turnover-portfolio',
      title: '6.3 Multi-Period Portfolio Optimization: Integrating Execution Costs into Alpha',
      markdownAndMath: String.raw`In real systematic trading, portfolio construction (Module 4) and optimal execution (Section 6.2) are **not separate problems**—they are coupled via **transaction cost / turnover drag**!

If you rebalance a multi-period portfolio daily using naive single-period Markowitz $\mathbf{w}_t = \frac{1}{\gamma}\Sigma^{-1}\boldsymbol{\alpha}_t$, noisy daily fluctuations in $\boldsymbol{\alpha}_t$ force you to churn 40% of your book every day, handing your entire alpha to market makers.

The institutional solution is **Multi-Period / Turnover-Penalized Convex Portfolio Optimization** (Boyd et al. / Gârleanu-Pedersen, 2013):

$$\mathbf{w}_t^* = \arg\max_{\mathbf{w}} \; \mathbf{w}^\top \boldsymbol{\alpha}_t - \frac{\gamma}{2}\mathbf{w}^\top \hat{\Sigma}_{\text{clean}} \mathbf{w} - \mathbf{c}_{\text{lin}}^\top |\mathbf{w} - \mathbf{w}_{t-1}| - \frac{1}{2}(\mathbf{w} - \mathbf{w}_{t-1})^\top \Lambda_{\text{imp}} (\mathbf{w} - \mathbf{w}_{t-1})$$

Look at the exact physical behavior of the two penalty terms:
1. **Linear Spread Cost ($\mathbf{c}_{\text{lin}}^\top |\Delta \mathbf{w}|$, $L_1$ penalty):** Creates a **No-Trade Zone (deadband)** around $\mathbf{w}_{t-1}$—if the marginal risk-adjusted alpha improvement does not exceed the bid-ask spread $c_{\text{lin}}$, the optimizer holds $\Delta w_i = 0$ identically!
2. **Quadratic Market Impact ($\frac{1}{2}\Delta \mathbf{w}^\top \Lambda_{\text{imp}}\Delta \mathbf{w}$, $L_2$ penalty):** In Gârleanu-Pedersen's exact dynamic programming solution, the optimal portfolio **trades smoothly partway toward an "aim portfolio"** $\mathbf{w}_{\text{aim}}$ (which weights both today's alpha and discounted future expected alphas):
   $$\mathbf{w}_t^* = (1 - \alpha_{\text{trade}})\mathbf{w}_{t-1} + \alpha_{\text{trade}}\mathbf{w}_{\text{aim},t}$$
   Fast-decaying alphas get heavily discounted in $\mathbf{w}_{\text{aim}}$ (never chase an edge that vanishes before you finish building the position!), whereas slow-decaying alphas let you glide patiently into the position with minimal impact.`,
      keyFormulas: [
        {
          label: 'Garleanu-Pedersen Partial-Rebalancing Aim Law',
          latex: String.raw`\Delta \mathbf{w}_t^* = \Lambda_{\text{rate}}\left(\mathbf{w}_{\text{aim},t} - \mathbf{w}_{t-1}\right), \qquad \mathbf{w}_{\text{aim},t} = \sum_{k=0}^{\infty} \psi_k\,\mathbb{E}_t\!\left[\mathbf{w}_{\text{MVO},t+k}\right]`,
          intuition: 'Optimal trading under impact never jumps straight to the frictionless Markowitz target; it trades steadily toward a horizon-weighted aim portfolio.',
        },
        {
          label: 'L1 No-Trade Zone Optimality Condition (Subgradient at Optimum)',
          latex: String.raw`\left|\left(\boldsymbol{\alpha}_t - \gamma \hat{\Sigma}\mathbf{w}_t^*\right)_i\right| < c_{\text{lin},i} \implies \Delta w_{i,t}^* = 0`,
          intuition: 'Evaluate the marginal risk-adjusted alpha gradient at the post-trade optimum w_t* (checking at w_{t-1} holds only when all other assets stay fixed or Sigma is diagonal, since trading a correlated hedge shifts asset i).',
        },
      ],
      pitfallCallout: {
        title: 'Evaluating Signals Only Before Costs Selects the Wrong Alpha Horizon',
        body: String.raw`A classic capstone mistake is optimizing model features on **gross** Sharpe, where fast 1-day mean-reversion signals dominate, only to discover after adding realistic 5–10 bps slippage + impact that a slower 10-day momentum/quality blend delivers $3\times$ higher **net** Sharpe. Always include realistic turnover + impact penalties inside your strategy evaluation loop.`,
      },
      pythonSnippet: {
        title: 'Closed-Form Quadratic-Impact Portfolio Smoothing Step',
        code: `import numpy as np

def smooth_impact_mvo_step(alpha: np.ndarray, cov: np.ndarray, w_prev: np.ndarray,
                           gamma: float = 2.0, lam_imp: float = 0.05) -> np.ndarray:
    """Solve max w'a - (gamma/2) w'Cov w - (lam_imp/2) ||w - w_prev||^2."""
    N = len(alpha)
    H = gamma * cov + lam_imp * np.eye(N)
    rhs = alpha + lam_imp * w_prev
    return np.linalg.solve(H, rhs)

rng = np.random.default_rng(12)
N = 30
cov = np.eye(N) * 0.04
w_prev = np.zeros(N)
alpha_t = rng.normal(0.0, 0.01, size=N)

w_raw = smooth_impact_mvo_step(alpha_t, cov, w_prev, lam_imp=0.0)
w_smooth = smooth_impact_mvo_step(alpha_t, cov, w_prev, lam_imp=0.10)
print("Raw L1 turnover   :", round(float(np.sum(np.abs(w_raw - w_prev))), 3))
print("Smooth L1 turnover:", round(float(np.sum(np.abs(w_smooth - w_prev))), 3))`,
        explanation:
          'Shows how adding a quadratic impact penalty seamlessly dampens portfolio turnover in a single linear solve.',
      },
    },
    {
      id: 'm6-s4-physics-to-qr-roadmap',
      title: '6.4 Breaking into Quant Research: The Physics-to-QR Playbook & Interview Strategy',
      markdownAndMath: String.raw`Why do top quantitative trading firms and hedge funds (Jane Street, Citadel, Two Sigma, DE Shaw, Jump, HRT, Optiver, SIG, RenTech) recruit physics graduates so aggressively? Because physicists already possess the hardest-to-teach instincts: **first-principles mathematical modeling, comfort with noisy experimental data, PDEs/stochastic intuition, and skepticism of fragile theories**.

What separates the physics applicants who **get QR offers** from those who get rejected? Closing four specific translation gaps:

1. **Speak the Native Language of Both Measures:** Never confuse $\mathbb{P}$ and $\mathbb{Q}$. Know when you are pricing/hedging (derivatives, Greeks, volatility surfaces, market making) vs. forecasting alpha (IC, breadth, turnover, transaction costs, purged CV).
2. **Ship Production-Grade Research Code (Not Messy Notebooks):** A hiring manager spending 45 seconds on your GitHub wants to see modular Python packages (unittest test suites, vectorized NumPy/SciPy, deterministic seeds, zero data-leakage assertions, clear README with reproducible plots and honest failure analysis)—not a single 900-line Jupyter notebook that downloads Yahoo Finance and claims Sharpe 4.2.
3. **Translate Physics Bullets into Quant Impact on Your CV:** Reframe your thesis/lab work around quantitative primitives: instead of *"Analyzed LHC muon calorimeter spectra,"* write *"Modeled low-SNR non-stationary time-series ($10^8$ events) using regularized state-space filters and false-discovery-rate controls, cutting false-trigger variance by 34%."* Pair this with your **QuantPath CV Capstone** (full purged walk-forward, RMT covariance cleaning, impact-adjusted net Sharpe, and DSR).
4. **Master the Four QR Interview Pillars:**
   - **Probability, Expected Value & Martingales:** Stopping times, Optional Stopping Theorem, reflection principle, Bayes updates, brainteasers with clean recursion.
   - **Statistics, Linear Algebra & Econometrics:** OLS derivations, multicollinearity, PCA/SVD, eigenvalues of structured matrices, hypothesis testing, multiple-testing corrections.
   - **Stochastic Calculus & Derivatives (desk-dependent):** Ito's lemma, Black-Scholes intuition, Gamma/Theta trade-offs, put-call parity, implied vol skew.
   - **Live Coding & Data Analysis:** Clean bug-free Python/C++ under time pressure (NumPy vectorization, dynamic programming, streaming algorithms, diagnosing a synthetic leaky dataset).

See CV_GUIDE.md in this repository for copy-ready LaTeX and Markdown CV bullets (framed honestly as a calibrated synthetic benchmark), a Physics-to-Quant translation matrix, real-data extension guides, and 12 deep QR interview defense Q&As.`,
      keyFormulas: [
        {
          label: 'The Quant Research Edge Equation (Career & Portfolio)',
          latex: String.raw`\text{Hiring Signal} = \text{Math Rigor} \times \text{Statistical Honesty (Zero Leakage)} \times \text{Clean Executable Code}`,
          intuition: 'An honest, leak-free OOS Sharpe 1.2 project with RMT cleaning, cost analysis, and DSR beats a fake leaky Sharpe 5.0 notebook every single time.',
        },
      ],
      pitfallCallout: {
        title: 'The #1 Resume Red Flag for Physics-to-Quant Applicants',
        body: String.raw`Claiming an unrealistic backtest result ("Built an LSTM predicting S&P 500 prices with 94% accuracy and Sharpe 6.8") instantly signals to any Quant Researcher that you have lookahead bias, normalized on the full series, predicted price levels instead of returns, or ignored transaction costs. Always highlight **how you prevented leakage** and **what broke under stress tests**.`,
      },
      pythonSnippet: {
        title: 'Sanity-Check Harness Every Quant Research Project Should Assert in unittest',
        code: `import numpy as np

def assert_no_lookahead_signal(signal_fn, prices: np.ndarray, shock_idx: int = 150) -> None:
    """Perturb prices STRICTLY AFTER shock_idx and verify signal[:shock_idx + 1] is bit-identical."""
    sig_orig = signal_fn(prices)
    prices_perturbed = prices.copy()
    prices_perturbed[shock_idx + 1 :] *= 1.35  # Huge future shock
    sig_pert = signal_fn(prices_perturbed)
    max_diff = float(np.max(np.abs(sig_orig[: shock_idx + 1] - sig_pert[: shock_idx + 1])))
    assert max_diff == 0.0, f"LOOKAHEAD LEAK DETECTED! max_diff={max_diff:.3e}"

# Example: strictly causal 20-day trailing return signal passes; centered MA would fail!
def causal_mom(p: np.ndarray) -> np.ndarray:
    out = np.zeros_like(p)
    out[20:] = p[20:] / p[:-20] - 1.0
    return out

rng = np.random.default_rng(0)
px = 100.0 * np.exp(np.cumsum(rng.normal(0, 0.01, size=250)))
assert_no_lookahead_signal(causal_mom, px)
print("Causal invariance unit test PASSED (zero future leakage).")`,
        explanation:
          'A brilliant, interview-impressive unit test pattern: perturb future prices after index t and assert bit-exact invariance of all signals up to t.',
      },
    },
  ],
  quizzes: [
    {
      id: 'm6-q1',
      difficulty: 'Derivation',
      prompt: String.raw`In the continuous-time Almgren-Chriss model with linear permanent impact $\gamma$, linear temporary impact $\eta$, volatility $\sigma$, and risk aversion $\lambda$, the optimal liquidation trajectory satisfies $\ddot{x} - \kappa^2 x = 0$. What is $\kappa$, and what schedule is recovered as $\lambda \to 0$?`,
      options: [
        String.raw`$\kappa = \sqrt{\frac{\gamma\sigma^2}{\eta}}$; as $\lambda \to 0$, liquidate everything instantaneously at $t = 0$.`,
        String.raw`$\kappa = \sqrt{\frac{\lambda\sigma^2}{\eta}}$; as $\lambda \to 0$, the schedule converges to uniform constant-rate TWAP $x(t) = X(1 - t/T)$.`,
        String.raw`$\kappa = \frac{\lambda\eta}{\sigma^2}$; as $\lambda \to 0$, hold all inventory until $t = T$.`,
        String.raw`$\kappa = \sqrt{\frac{\lambda\eta}{\sigma^2}}$; as $\lambda \to 0$, the schedule converges to VWAP.`,
      ],
      correctIndex: 1,
      explanation: String.raw`From the Lagrangian $L = \eta\dot{x}^2 + \lambda\sigma^2 x^2$, Euler-Lagrange gives $2\eta\ddot{x} - 2\lambda\sigma^2 x = 0 \implies \kappa = \sqrt{\lambda\sigma^2/\eta}$. Notably, linear permanent impact $\gamma$ drops out because $\int_0^T \gamma x \dot{x}\,dt = -\frac{1}{2}\gamma X^2$ is a boundary term! As $\lambda \to 0$, $\kappa \to 0$ and $\frac{\sinh(\kappa(T-t))}{\sinh(\kappa T)} \to 1 - t/T$ (TWAP).`,
    },
    {
      id: 'm6-q2',
      difficulty: 'QR Interview',
      prompt: String.raw`Under the universal square-root market impact law $\Delta P/P \approx Y\sigma\sqrt{Q/V}$, suppose executing a meta-order of $Q = 10{,}000$ shares incurs $8\text{ bps}$ of market impact. If you quadruple the order size to $Q = 40{,}000$ shares in the same stock and liquidity regime, what is the expected impact in basis points and the total *dollar* impact cost?`,
      options: [
        String.raw`Impact $= 32\text{ bps}$; total dollar cost scales by $16\times$.`,
        String.raw`Impact $= 16\text{ bps}$; total dollar cost scales by $8\times$.`,
        String.raw`Impact $= 8\text{ bps}$; total dollar cost scales by $4\times$.`,
        String.raw`Impact $= 11.3\text{ bps}$; total dollar cost scales by $5.66\times$.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Because relative price impact scales as $\sqrt{Q}$, quadrupling $Q$ multiplies bps impact by $\sqrt{4} = 2\times$ (from $8\text{ bps}$ to $16\text{ bps}$). Total dollar cost is $\text{Notional} \times \text{Impact} \propto Q \cdot Q^{1/2} = Q^{3/2}$, so quadrupling $Q$ increases dollar cost by $4^{3/2} = 8\times$.`,
    },
    {
      id: 'm6-q3',
      difficulty: 'Conceptual',
      prompt: String.raw`In Kyle's (1985) market microstructure model, $\lambda_{\text{Kyle}} = \frac{\sigma_v}{2\sigma_u}$. What happens to market liquidity (inverse of $\lambda_{\text{Kyle}}$) immediately before a major corporate earnings announcement when fundamental uncertainty $\sigma_v$ doubles while retail noise volume $\sigma_u$ stays constant?`,
      options: [
        String.raw`Price impact $\lambda_{\text{Kyle}}$ doubles (liquidity dries up and spreads widen) because market makers face twice as much adverse-selection risk.`,
        String.raw`Price impact $\lambda_{\text{Kyle}}$ halves because informed traders trade more quietly.`,
        String.raw`Price impact is unaffected because $\sigma_u$ did not change.`,
        String.raw`Permanent impact drops to zero.`,
      ],
      correctIndex: 0,
      explanation: String.raw`Because $\lambda_{\text{Kyle}} = \sigma_v / (2\sigma_u)$, doubling fundamental uncertainty $\sigma_v$ doubles market makers' expected loss to informed traders per share traded, forcing them to double price impact and widen quoted spreads.`,
    },
    {
      id: 'm6-q4',
      difficulty: 'Conceptual',
      prompt: String.raw`In turnover-penalized portfolio optimization, what is the qualitative difference between an $L_1$ linear spread penalty $c\|\mathbf{w} - \mathbf{w}_{t-1}\|_1$ and an $L_2$ quadratic impact penalty $\frac{\eta}{2}\|\mathbf{w} - \mathbf{w}_{t-1}\|_2^2$?`,
      options: [
        String.raw`Both create identical proportional trading schedules.`,
        String.raw`The $L_1$ penalty creates a strict No-Trade Zone (exact zero trades for small alpha shifts), whereas the $L_2$ penalty always trades at least slightly toward the target while slicing large trades smoothly over multiple periods.`,
        String.raw`The $L_2$ penalty creates a No-Trade Zone while $L_1$ trades continuously.`,
        String.raw`Only the $L_1$ penalty is convex.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Because $|x|$ has a non-differentiable kink at $0$ with subgradient $[-1, +1]$, small alpha gradients inside $[-c, +c]$ yield $\Delta w_i = 0$ identically (no-trade deadband). In contrast, $\frac{\eta}{2}x^2$ has zero slope at $0$ and steep slope for large $|x|$, smoothly damping large rebalances over time (Garleanu-Pedersen aim-tracking).`,
    },
  ],
  codeLab: {
    id: 'm6-lab-almgren-chriss',
    title: 'Implement Almgren-Chriss Optimal Execution & Causal Signal Invariance Test',
    repoPath: 'quantlab/core/execution_almgren_chriss.py',
    objective:
      'Implement the closed-form Almgren-Chriss optimal execution trajectory, compute its mean-variance frontier (Expected Implementation Shortfall vs. Execution Std), and verify causal zero-lookahead invariants.',
    starterCode: `import numpy as np


def almgren_chriss_trajectory(
    X: float,
    T: float,
    n_steps: int,
    sigma: float,
    eta: float,
    gamma: float,
    risk_aversion: float,
) -> dict[str, np.ndarray | float]:
    """Compute exact Almgren-Chriss inventory path, trade list, expected IS, and IS variance."""
    # TODO 1: Compute kappa = sqrt(risk_aversion * sigma^2 / eta)
    # TODO 2: Handle kappa*T -> 0 safely (TWAP) vs sinh(kappa*(T - t))/sinh(kappa*T)
    # TODO 3: Compute trades = -diff(x), expected_is = 0.5*gamma*X^2 + eta*sum((trades/dt)^2)*dt,
    #         and variance_is = sigma^2 * sum(x[:-1]^2) * dt
    raise NotImplementedError("Implement Almgren-Chriss trajectory and cost metrics")
`,
    solutionCode: `import numpy as np


def almgren_chriss_trajectory(
    X: float,
    T: float,
    n_steps: int,
    sigma: float,
    eta: float,
    gamma: float,
    risk_aversion: float,
) -> dict[str, np.ndarray | float]:
    """Compute exact Almgren-Chriss inventory path, trade list, expected IS, and IS variance."""
    t = np.linspace(0.0, T, n_steps + 1)
    dt = T / float(n_steps)
    kappa = float(np.sqrt(max(risk_aversion, 0.0) * (sigma**2) / eta))

    if kappa * T < 1e-6:
        inventory = X * (1.0 - t / T)
    else:
        # Overflow-safe identity for sinh(kappa*(T - t)) / sinh(kappa*T) (avoids inf/inf for kappa*T > 710)
        inventory = (
            X
            * np.exp(-kappa * t)
            * (-np.expm1(-2.0 * kappa * (T - t)))
            / (-np.expm1(-2.0 * kappa * T))
        )

    trades = -np.diff(inventory)
    perm_cost = 0.5 * gamma * (X**2)
    temp_cost = float(eta * np.sum((trades / dt) ** 2) * dt)
    expected_is = float(perm_cost + temp_cost)
    variance_is = float((sigma**2) * np.sum(inventory[:-1] ** 2) * dt)

    return {
        "times": t,
        "inventory": inventory,
        "trades": trades,
        "kappa": kappa,
        "expected_is": expected_is,
        "std_is": float(np.sqrt(max(variance_is, 0.0))),
    }
`,
    mathHintLatex: String.raw`x^*(t) = X\frac{\sinh(\kappa(T-t))}{\sinh(\kappa T)}, \quad \mathbb{E}[\text{IS}] = \frac{1}{2}\gamma X^2 + \eta\int_0^T \dot{x}^2\,dt, \quad \operatorname{Var}(\text{IS}) = \sigma^2 \int_0^T x(t)^2\,dt`,
    verificationCommand: String.raw`python -m unittest quantlab.tests.test_projects.TestProject3RMTAndAlmgrenChriss.test_almgren_chriss_boundaries_twap_frontier_and_mc quantlab.tests.test_capstone.TestCapstonePipeline.test_02_features_strict_causality_and_normalization quantlab.tests.test_capstone.TestCapstonePipeline.test_07_portfolio_constraints_and_tc_turnover_reduction -v`,
  },
};
