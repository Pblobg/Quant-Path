import type { CourseModule } from '../types/course';

export const module2: CourseModule = {
  id: 'module-2',
  number: 2,
  shortTitle: 'Delta Hedging & Vol',
  title: "Ito's Lemma in the Wild: Dynamic Replication, Discrete Hedging Error & Volatility Surfaces",
  subtitle:
    'How the Black-Scholes PDE collapses into the Heat Equation, why real drift cancels, discrete Gamma P&L variance, Leland transaction costs, and Heston implied vol smiles.',
  estimatedHours: 6,
  measureTag: 'Q-Measure (Pricing)',
  simulatorId: 'delta-hedging',
  simulatorBrief: String.raw`Simulate 120 Monte Carlo paths of a short ATM 6-month European call ($S_0 = K = 100$, $T = 0.5$, $r = 3\%$) dynamically delta-hedged over $N$ discrete steps ($\Delta t = T/N$). Vary rebalance steps $N$, realized vs. implied volatility ($\sigma_{\text{real}}, \sigma_{\text{imp}}$), one-way proportional cost $k$ (bps), and the **Leland Modified Vol** toggle to inspect the terminal P&L histogram, sample spot vs. $\Delta_t$ trajectory, and the trade-off curve of replication Std ($\propto N^{-1/2}$, i.e., variance $\propto \Delta t$) against mean cost drag ($\propto k\sqrt{N}$).`,
  physicsBridge: {
    physicsConcept: '1D Heat / Diffusion Equation & Feynman-Kac Path Integral',
    physicsEquationLatex: String.raw`\frac{\partial u}{\partial \tau} = \frac{\partial^2 u}{\partial x^2}, \qquad u(x,\tau) = \int_{-\infty}^{\infty} \frac{e^{-(x-y)^2/(4\tau)}}{\sqrt{4\pi\tau}}\,u(y,0)\,dy`,
    quantConcept: 'Black-Scholes-Merton PDE & Self-Financing Delta Replication',
    quantEquationLatex: String.raw`\frac{\partial V}{\partial t} + \frac{1}{2}\sigma^2 S^2 \frac{\partial^2 V}{\partial S^2} + r S \frac{\partial V}{\partial S} - r V = 0`,
    whereAnalogyBreaks: String.raw`The Heat Equation assumes continuous, frictionless diffusion with constant thermal diffusivity $\sigma^2$. In real options markets, rebalancing is discrete (leaving unhedged Gamma variance $\propto \Delta t$), proportional bid-ask costs scale as $k/\sqrt{\Delta t}$ (diverging in the continuous limit!), and volatility itself is stochastic and correlated with spot, generating a non-flat implied volatility surface $\sigma_{\text{imp}}(K,T)$.`,
  },
  sections: [
    {
      id: 'm2-s1-bs-pde-heat',
      title: '2.1 Self-Financing Delta Hedge, Why Physical Drift Cancels & the Heat Equation Map',
      markdownAndMath: String.raw`Every physics graduate recognizes the Black-Scholes PDE immediately—it is a backward parabolic diffusion equation. What makes it financially miraculous is *how* the physical drift $\mu$ disappears completely.

Suppose an asset follows $dS_t = \mu S_t\,dt + \sigma S_t\,dW_t^{\mathbb{P}}$, and we hold a hedged **self-financing** portfolio consisting of one option, $-\Delta_t$ shares, and a cash account funded at rate $r$. Because share rebalances are financed internally from the cash account (holding $\Delta_t$ fixed across $[t, t+dt]$, so the rebalancing terms $-S_t\,d\Delta_t - d\langle \Delta, S\rangle_t$ cancel against the cash-account change), the net differential of $\Pi_t = V(S_t, t) - \Delta_t S_t$ by Ito's lemma is:

$$d\Pi_t = \left(\frac{\partial V}{\partial t} + \frac{1}{2}\sigma^2 S_t^2 \frac{\partial^2 V}{\partial S^2}\right)dt + \left(\frac{\partial V}{\partial S} - \Delta_t\right)dS_t$$

Choosing the instantaneous **delta hedge** $\Delta_t = \frac{\partial V}{\partial S}$ annihilates the **entire** $dS_t = \mu S_t\,dt + \sigma S_t\,dW_t^{\mathbb{P}}$ term—simultaneously removing *both* the stochastic noise $dW_t^{\mathbb{P}}$ *and* the physical drift $\mu$! Because $\Pi_t$ is now locally risk-free, no-arbitrage dictates $d\Pi_t = r \Pi_t\,dt = r(V - S\frac{\partial V}{\partial S})\,dt$, yielding the **Black-Scholes PDE**:

$$\frac{\partial V}{\partial t} + \frac{1}{2}\sigma^2 S^2 \frac{\partial^2 V}{\partial S^2} + r S \frac{\partial V}{\partial S} - r V = 0$$

Notice the trader's interpretation of the PDE at $r = 0$:

$$\Theta + \frac{1}{2}\sigma^2 S^2 \Gamma = 0$$

Every option desk lives by this **Theta-Gamma conservation law**: being long convexity ($\Gamma > 0$) requires paying time decay ($\Theta < 0$) at the exact fair breakeven variance rate $\sigma^2$.

**Exact Reduction to the 1D Heat Equation:**
Set dimensionless scaled diffusion time $\tilde{\tau} = \frac{1}{2}\sigma^2(T - t)$, log-moneyness $x = \ln(S/K)$, and $q = \frac{2r}{\sigma^2}$. Factoring out the drift and discounting via

$$V(S,t) = K\, e^{-\frac{1}{2}(q-1)x - \frac{1}{4}(q+1)^2 \tilde{\tau}}\, u(x, \tilde{\tau})$$

transforms the Black-Scholes PDE identically into the canonical Heat Equation $\partial_{\tilde{\tau}} u = \partial_{xx} u$. For a **European call** payoff $V(S, T) = \max(S - K, 0)$, convolving the transformed initial condition $u(x,0) = \max(e^{\frac{1}{2}(q+1)x} - e^{\frac{1}{2}(q-1)x}, 0)$ with the Gaussian heat kernel directly produces the closed-form Black-Scholes call formula!`,
      keyFormulas: [
        {
          label: 'Black-Scholes Call Formula & Greeks',
          latex: String.raw`C = S\Phi(d_1) - K e^{-r\tau}\Phi(d_2), \quad d_{1,2} = \frac{\ln(S/K) + (r \pm \frac{1}{2}\sigma^2)\tau}{\sigma\sqrt{\tau}}, \quad \Gamma = \frac{\phi(d_1)}{S\sigma\sqrt{\tau}} \quad (\tau = T - t)`,
          intuition: 'Here tau = T - t is unscaled time-to-maturity (distinct from scaled diffusion time above). Phi(d_1) is the hedge ratio (delta), Phi(d_2) is the Q-measure exercise probability, and Gamma peaks sharply near-the-money as expiry approaches.',
        },
        {
          label: 'The Fundamental Trading Identity (P&L Attribution)',
          latex: String.raw`d\Pi_t^{\text{hedged}} - r\Pi_t^{\text{hedged}}\,dt = \frac{1}{2}\Gamma_t^{\text{imp}} S_t^2 \left(\sigma_{\text{real},t}^2 - \sigma_{\text{imp}}^2\right)dt \quad \text{(for } r=0:\; d\Pi_t^{\text{hedged}} = \text{RHS)}`,
          intuition: 'For a self-financing long option purchased and continuously delta-hedged at sigma_imp, excess-over-risk-free P&L accrues strictly as half dollar-Gamma times (realized minus implied variance); terminal P&L compounds each increment by exp(r(T - t)).',
        },
      ],
      pitfallCallout: {
        title: 'Delta-Hedging at Implied Vol vs. Realized Vol Gives Different Pathwise P&L',
        body: String.raw`In the fundamental trading identity, if you buy a cheap option ($\sigma_{\text{imp}} < \sigma_{\text{real}}$) and continuously hedge using **implied volatility** $\sigma_{\text{imp}}$, your terminal P&L accrues smoothly and strictly positively along every path: $\int_0^T e^{r(T-t)}\frac{1}{2}\Gamma^{\text{imp}} S_t^2 (\sigma_{\text{real}}^2 - \sigma_{\text{imp}}^2)\,dt$ (with $e^{r(T-t)} = 1$ when $r = 0$). However, the total dollar P&L is **path-dependent** because $\Gamma^{\text{imp}}(S_t, t)$ vanishes if spot wanders far out-of-the-money! Conversely, hedging with true constant $\sigma_{\text{real}}$ locks in a deterministic present-value profit $C(\sigma_{\text{real}}) - C(\sigma_{\text{imp}})$ upfront (or $e^{rT}[C(\sigma_{\text{real}}) - C(\sigma_{\text{imp}})]$ at maturity $T$), at the cost of noisy mark-to-market swings along the path.`,
      },
      pythonSnippet: {
        title: 'Vectorized Black-Scholes Pricing & Analytical Greeks',
        code: `import numpy as np
from scipy.stats import norm

def bs_call_greeks(S: np.ndarray, K: float, T: float, r: float, sigma: float) -> dict[str, np.ndarray]:
    """Vectorized Black-Scholes call price, delta, gamma, vega, and theta."""
    S = np.asarray(S, dtype=float)
    sqrt_T = np.sqrt(np.maximum(T, 1e-12))
    d1 = (np.log(S / K) + (r + 0.5 * sigma**2) * T) / (sigma * sqrt_T)
    d2 = d1 - sigma * sqrt_T
    pdf_d1 = norm.pdf(d1)

    price = S * norm.cdf(d1) - K * np.exp(-r * T) * norm.cdf(d2)
    delta = norm.cdf(d1)
    gamma = pdf_d1 / (S * sigma * sqrt_T)
    vega = S * pdf_d1 * sqrt_T
    theta = -(S * pdf_d1 * sigma) / (2.0 * sqrt_T) - r * K * np.exp(-r * T) * norm.cdf(d2)
    return {"price": price, "delta": delta, "gamma": gamma, "vega": vega, "theta": theta}

g = bs_call_greeks(np.array([95.0, 100.0, 105.0]), K=100.0, T=0.25, r=0.04, sigma=0.20)
print("Deltas:", np.round(g["delta"], 4), "Gammas:", np.round(g["gamma"], 5))`,
        explanation:
          'Computes exact analytical Black-Scholes price and first/second-order Greeks, vectorized over spot arrays for fast Monte Carlo hedging simulations.',
      },
    },
    {
      id: 'm2-s2-discrete-hedging-error',
      title: '2.2 Discrete Rebalancing Error: Exact Gamma Variance & Chi-Squared Skewness',
      markdownAndMath: String.raw`In the continuous-time limit $\Delta t \to 0$, Ito's quadratic variation $(\Delta W_t)^2 \to dt$ becomes deterministic. Over a **finite** rebalancing interval $\Delta t$ (e.g., hedging once per day, $\Delta t = 1/252$), the realized squared increment $(\Delta S_t)^2 \approx \sigma^2 S_t^2 Z_t^2 \Delta t$ is random, where $Z_t \sim \mathcal{N}(0, 1)$!

Taylor-expanding a short option + long delta hedge over $[t, t+\Delta t]$ when $\sigma_{\text{real}} = \sigma_{\text{imp}} = \sigma$ gives the single-step replication error:

$$\Delta \text{P\&L}_t = -\frac{1}{2}\Gamma_t S_t^2 \sigma^2 \left(Z_t^2 - 1\right)\Delta t + \mathcal{O}(\Delta t^{3/2})$$

Look closely at the distribution of $-(Z_t^2 - 1)$:
- **Zero Mean:** $\mathbb{E}[Z_t^2 - 1] = 0$, so discrete hedging is asymptotically unbiased.
- **Exact Variance:** Since $\operatorname{Var}(Z_t^2) = 2$, the single-step hedging variance is
  $$\operatorname{Var}(\Delta \text{P\&L}_t \mid \mathcal{F}_t) = \frac{1}{2}\Gamma_t^2 S_t^4 \sigma^4 (\Delta t)^2$$
  Summing $N = T/\Delta t$ uncorrelated steps yields the celebrated **Boyle-Emanuel (1980) / Bertsimas-Kogan-Lo** total hedging variance:
  $$\operatorname{Var}(\text{P\&L}_T) \approx \frac{\Delta t}{2} \mathbb{E}\!\left[\int_0^T \Gamma_t^2 S_t^4 \sigma^4\,dt\right] \propto \Delta t$$
  Thus, standard deviation of hedging error scales as $\sqrt{\Delta t} \propto 1/\sqrt{N}$: to cut hedging error in half, you must hedge **4 times as often**!
- **Negative Skewness for Short Gamma:** Because $Z_t^2 \sim \chi_1^2$ is heavily right-skewed, a **short-gamma** dealer earns small steady positive theta ticks on quiet days ($Z_t^2 < 1$) and suffers sudden sharp losses on tail moves ($Z_t^2 \gg 1$).`,
      keyFormulas: [
        {
          label: 'Single-Step Discrete Hedging Error',
          latex: String.raw`\Delta \text{P\&L}_t \approx -\frac{1}{2}\Gamma_t S_t^2 \sigma^2 (Z_t^2 - 1)\Delta t, \qquad Z_t \sim \mathcal{N}(0,1)`,
          intuition: 'Discrete hedging error is driven by the randomness of realized squared moves relative to expected variance—a centered chi-squared shock scaled by dollar gamma.',
        },
        {
          label: 'Total Replication Error Standard Deviation',
          latex: String.raw`\operatorname{Std}(\text{P\&L}_T) \approx \sqrt{\frac{\Delta t}{2}\int_0^T \mathbb{E}\!\left[\Gamma_t^2 S_t^4 \sigma^4\right]dt} = \mathcal{O}\!\left(N^{-1/2}\right)`,
          intuition: 'Halving replication risk requires quadrupling rebalancing frequency, which runs straight into the wall of transaction costs.',
        },
      ],
      pitfallCallout: {
        title: 'Pin Risk Near Expiry: Conditional Divergence vs. Digital Option Breakdown',
        body: String.raw`For a vanilla call/put pinned right at the strike ($S_t \approx K, T - t \to 0$), $\Gamma_t \sim (T-t)^{-1/2}$, so **pointwise/conditional** on staying ATM, $\Gamma_t^2 \sim (T-t)^{-1}$ is logarithmically non-integrable at $t = T$ (creating acute **pin risk** as delta snaps between $0$ and $1$). **Unconditionally**, however, the probability of landing inside the high-Gamma zone $|S_t - K| \sim K\sigma\sqrt{T-t}$ shrinks as $\mathcal{O}(\sqrt{T-t})$, so $\mathbb{E}[\Gamma_t^2 S_t^4] = \mathcal{O}((T-t)^{-1/2})$ **remains integrable** and global $\operatorname{Std}(\text{P\&L}_T) = \mathcal{O}(\sqrt{\Delta t})$ still holds for vanilla calls and puts! Discontinuous payoffs (**digital / barrier** options, where $\Gamma_t \sim (T-t)^{-1}$) are what genuinely break $\mathcal{O}(\sqrt{\Delta t})$ scaling down to $\mathcal{O}(\Delta t^{1/4})$.`,
      },
      pythonSnippet: {
        title: 'Verifying Discrete Hedging Error Scaling with Rebalancing Steps N',
        code: `import numpy as np
from scipy.stats import norm

def simulate_hedging_pnl(n_steps: int, n_paths: int = 2000, S0: float = 100.0,
                         K: float = 100.0, T: float = 0.25, sigma: float = 0.20) -> np.ndarray:
    rng = np.random.default_rng(42)
    dt = T / n_steps
    S = np.full(n_paths, S0)
    # Initial call price (r = 0 for clarity)
    d1 = (np.log(S / K) + 0.5 * sigma**2 * T) / (sigma * np.sqrt(T))
    d2 = d1 - sigma * np.sqrt(T)
    cash = S * norm.cdf(d1) - K * norm.cdf(d2)  # Short call proceeds
    delta = norm.cdf(d1)
    cash -= delta * S  # Buy delta shares

    for step in range(1, n_steps):
        z = rng.standard_normal(n_paths)
        S = S * np.exp(-0.5 * sigma**2 * dt + sigma * np.sqrt(dt) * z)
        tau = T - step * dt
        d1 = (np.log(S / K) + 0.5 * sigma**2 * tau) / (sigma * np.sqrt(tau))
        new_delta = norm.cdf(d1)
        cash -= (new_delta - delta) * S
        delta = new_delta

    # Final step
    z = rng.standard_normal(n_paths)
    S = S * np.exp(-0.5 * sigma**2 * dt + sigma * np.sqrt(dt) * z)
    payoff = np.maximum(S - K, 0.0)
    return cash + delta * S - payoff

for N in [10, 40, 160]:
    pnl = simulate_hedging_pnl(N)
    print(f"N={N:3d}: Mean={pnl.mean():+.4f}, Std={pnl.std():.4f}, Std*sqrt(N)={pnl.std()*np.sqrt(N):.3f}")`,
        explanation:
          'Confirms numerically that discrete delta-hedging standard deviation scales accurately as O(1/sqrt(N)) while maintaining zero mean when realized vol equals implied vol.',
      },
    },
    {
      id: 'm2-s3-leland-costs',
      title: '2.3 Transaction Costs & Leland’s Effective Volatility',
      markdownAndMath: String.raw`In real markets, every time you rebalance $\Delta_t$ by $\delta\Delta_t \approx \Gamma_t \Delta S_t$, you cross the bid-ask spread and pay a proportional transaction cost $k \cdot S_t |\delta \Delta_t|$ (where $k$ is half the relative bid-ask spread, e.g., $k = 5\text{ bps} = 5\times 10^{-4}$).

Look at the tragic scaling law of total expected transaction costs over $[0, T]$:
Because $|\Delta S_t| \approx \sigma S_t \sqrt{\Delta t}\,|Z_t|$ and $\mathbb{E}[|Z_t|] = \sqrt{2/\pi}$, the expected cost per step is:

$$\mathbb{E}[\text{Cost}_t] = k S_t |\Gamma_t| \sigma S_t \sqrt{\frac{2}{\pi}\Delta t}$$

Summing over $N = T/\Delta t$ steps multiplies by $1/\Delta t$, giving total expected cost:

$$\mathbb{E}[\text{Total Cost}] \approx \int_0^T k \sqrt{\frac{2}{\pi \Delta t}}\,\sigma S_t^2 |\Gamma_t|\,dt \propto \frac{1}{\sqrt{\Delta t}} \to \infty \quad \text{as } \Delta t \to 0!$$

Because Brownian motion has **infinite total variation**, continuous delta hedging with any nonzero proportional transaction cost $k > 0$ bankrupts you almost surely!

**Leland's Solution (1985):**
Notice that the expected cost per unit time $\frac{1}{2}\left(k\sqrt{\frac{8}{\pi\Delta t}}\,\sigma\right) S^2 |\Gamma|$ has the **exact same functional form** as the Black-Scholes Gamma term $\frac{1}{2}\sigma^2 S^2 \Gamma$! Therefore, for a convex payoff ($\Gamma \ge 0$), folding the expected hedging cost into the PDE simply replaces $\sigma^2$ with **Leland's modified variance**:

$$\sigma_{\text{Leland}}^2 = \sigma^2 \left(1 \pm \text{Le}\right), \qquad \text{Le} = \sqrt{\frac{2}{\pi}} \frac{2k}{\sigma\sqrt{\Delta t}} = \sqrt{\frac{8}{\pi}} \frac{k}{\sigma\sqrt{\Delta t}}$$

Use the $+$ sign when **selling** (replicating a short call/put, where you must charge *more* to cover costs) and the $-$ sign when **buying** (where costs reduce what you can pay). This directly explains why real options have a **bid-ask spread in implied volatility**! Furthermore, balancing replication variance ($\propto \Delta t$) against transaction cost ($\propto k/\sqrt{\Delta t}$) under CARA utility $U(W) = -e^{-\gamma_{\text{aversion}} W}$ yields **Whalley-Wilmott no-trade bands** around Black-Scholes delta: only trade when $|\Delta_{\text{held}} - \Delta_{\text{BS}}| > \delta^* \propto \left(\frac{3 k S \Gamma^2}{2 \gamma_{\text{aversion}}}\right)^{1/3}$, where $\gamma_{\text{aversion}}$ has units of $\$^{-1}$ (making $\delta^*$ dimensionless).`,
      keyFormulas: [
        {
          label: 'Leland Number & Adjusted Volatility',
          latex: String.raw`\text{Le} = \sqrt{\frac{8}{\pi}}\,\frac{k}{\sigma\sqrt{\Delta t}}, \qquad \sigma_{\text{ask}}^2 = \sigma^2(1 + \text{Le}), \qquad \sigma_{\text{bid}}^2 = \sigma^2(1 - \text{Le})`,
          intuition: 'Maps discrete bid-ask friction directly into an implied-volatility markup; if Le >= 1 for a buyer, costs overwhelm gamma and dynamic replication is impossible.',
        },
        {
          label: 'Whalley-Wilmott Optimal Hedge Bandwidth',
          latex: String.raw`\delta^* = \left(\frac{3}{2}\frac{e^{-r(T-t)} k S \Gamma^2}{\gamma_{\text{aversion}}}\right)^{1/3}`,
          intuition: String.raw`Here $\gamma_{\text{aversion}}$ is CARA absolute risk aversion (units $\$^{-1}$), $k$ is one-way proportional cost, and $S\Gamma^2$ has units $\$^{-1}$, making $\delta^*$ dimensionless. Institutional desks hedge on a move-based band proportional to $k^{1/3}\Gamma^{2/3}$.`,
        },
      ],
      pitfallCallout: {
        title: 'Time-Based Hedging vs. Move-Based (Delta-Band) Hedging',
        body: String.raw`Textbooks focus on fixed-interval hedging ($\Delta t = 1$ day), which wastes spread trading tiny noise moves on calm days while under-hedging fast crashes. Production vol desks use **delta-band (trigger) hedging**: you only rebalance when $|\Delta_{\text{portfolio}}| > \delta^*$. Move-based hedging strictly dominates clock-based hedging on the cost-vs-variance frontier.`,
      },
      pythonSnippet: {
        title: 'Computing Leland Bid/Ask Implied Vols & Optimal Rebalancing Frontier',
        code: `import numpy as np

def leland_vols(sigma: float, k_bps: float, dt_days: float) -> tuple[float, float, float]:
    """Return (leland_number, sigma_bid, sigma_ask) for half-spread k in bps."""
    k = k_bps * 1e-4
    dt = dt_days / 252.0
    le = np.sqrt(8.0 / np.pi) * k / (sigma * np.sqrt(dt))
    sig_ask = sigma * np.sqrt(1.0 + le)
    sig_bid = sigma * np.sqrt(max(0.0, 1.0 - le))
    return float(le), float(sig_bid), float(sig_ask)

for dt_days in [5.0, 1.0, 0.25, 0.05]:
    le, sb, sa = leland_vols(sigma=0.20, k_bps=5.0, dt_days=dt_days)
    print(f"dt={dt_days:4.2f}d -> Le={le:.3f}, Vol Bid/Ask = {100*sb:.2f}% / {100*sa:.2f}%")`,
        explanation:
          'Illustrates how hedging too frequently (every 20 minutes at 5 bps half-spread) inflates the Leland number and widens the effective vol bid-ask spread dramatically.',
      },
    },
    {
      id: 'm2-s4-heston-vol-surface',
      title: '2.4 Beyond Constant Vol: Heston Stochastic Volatility & the Implied Volatility Surface',
      markdownAndMath: String.raw`If Black-Scholes were literally true, inverting the Black-Scholes formula $C_{\text{BS}}(S, K, T, r, \sigma_{\text{imp}}) = C_{\text{mkt}}(K, T)$ across all strikes $K$ and maturities $T$ would yield a **flat horizontal plane** $\sigma_{\text{imp}}(K, T) \equiv \sigma$.

In reality, since the October 1987 crash, equity index options exhibit a steep **volatility skew (smirk)**—low-strike out-of-the-money puts trade at dramatically higher implied volatilities than ATM or OTM calls—while FX and commodity options often display a symmetric **volatility smile**.

How do two empirical stylized facts from Module 1 generate the smile and skew?
1. **Volatility of Volatility ($\xi > 0$) $\implies$ Smile Curvature (Wings):** Random variance creates fat tails (kurtosis) in $S_T$, making both deep OTM puts and deep OTM calls worth more than under Gaussian GBM.
2. **Spot-Vol Correlation ($\rho < 0$, Leverage Effect) $\implies$ Downward Skew:** When spot drops, volatility spikes, stretching the left tail and compressing the right tail.

The canonical physics-friendly continuous-time model is **Heston's Stochastic Volatility Model (1993)** under $\mathbb{Q}$:

$$dS_t = r S_t\,dt + \sqrt{v_t} S_t\,dW_t^{(1)}$$
$$dv_t = \kappa(\theta - v_t)\,dt + \xi \sqrt{v_t}\,dW_t^{(2)}, \qquad d\langle W^{(1)}, W^{(2)} \rangle_t = \rho\,dt$$

Here $v_t$ follows a mean-reverting Cox-Ingersoll-Ross (CIR) square-root diffusion with long-run variance $\theta$, mean-reversion speed $\kappa$, and vol-of-vol $\xi$. Provided the **Feller condition** $2\kappa\theta \ge \xi^2$ holds (with $v_0 > 0$), $v_t$ stays strictly positive almost surely (in equity markets, calibrated parameters frequently *violate* Feller, requiring careful discretization schemes such as full-truncation Euler). Because Heston belongs to the affine diffusion family, the **characteristic function of the log-price** $\phi(u) = \mathbb{E}^{\mathbb{Q}}[e^{iu\ln S_T}]$ (and its logarithm, the cumulant-generating function) has a closed-form analytical solution, enabling millisecond pricing via Fourier inversion (Carr-Madan FFT, Lewis, or COS method).

Finally, remember **Dupire's Local Volatility** theorem: one can also match *any* arbitrage-free static surface $\sigma_{\text{imp}}(K,T)$ exactly with a deterministic state-dependent volatility $\sigma_{\text{loc}}(S,t)$. Why do desks still need stochastic vol like Heston or SABR? Because local vol predicts that the smile will *flatten* in the future and gives wrong forward-starting option prices and wrong hedge ratios (Vanna/Volga dynamics).`,
      keyFormulas: [
        {
          label: 'Heston Coupled SDE System & Feller Condition',
          latex: String.raw`dv_t = \kappa(\theta - v_t)\,dt + \xi\sqrt{v_t}\,dW_t^{(2)}, \qquad 2\kappa\theta \ge \xi^2`,
          intuition: 'Mean-reverting stochastic variance coupled to spot via correlation rho: rho < 0 tilts the implied vol smile into an equity skew; xi bends the wings upward.',
        },
        {
          label: 'Breeden-Litzenberger Risk-Neutral Density',
          latex: String.raw`q_{\mathbb{Q}}(K, T) = e^{rT}\frac{\partial^2 C_{\text{mkt}}(K, T)}{\partial K^2} \ge 0`,
          intuition: 'The second strike derivative of call prices is the discounted risk-neutral PDF (a butterfly spread!). Negative convexity implies a static butterfly arbitrage.',
        },
      ],
      pitfallCallout: {
        title: 'Using Naive Black-Scholes Delta When the Vol Smile Moves with Spot',
        body: String.raw`Be careful to distinguish **static strike skew** ($\frac{\partial \sigma_{\text{imp}}}{\partial K} < 0$ for equities) from **spot-vol co-movement** at fixed strike $K$ ($\frac{\partial \sigma_{\text{imp}}(K)}{\partial S}$):
- Under **sticky-strike**, $\frac{\partial \sigma_{\text{imp}}(K)}{\partial S} = 0$, so $\Delta_{\text{total}} = \Delta_{\text{BS}}$.
- Under **sticky-delta** (sticky-moneyness, $\sigma_{\text{imp}} = f(K/S)$), $\frac{\partial \sigma_{\text{imp}}(K)}{\partial S} = -\frac{K}{S}\frac{\partial \sigma_{\text{imp}}}{\partial K} > 0$, which **raises** call delta above $\Delta_{\text{BS}}$.
- Negative co-movement $\mathbb{E}[d\sigma_{\text{imp}}(K)\mid dS]/dS < 0$ occurs when the skew-stickiness ratio satisfies $\text{SSR} > 1$ (e.g., stochastic vol with negative leverage $\rho < 0$, or short-dated local vol), yielding a **minimum-variance delta** $\Delta_{\text{MV}} = \Delta_{\text{BS}} + \mathcal{V}_{\text{BS}}\frac{\operatorname{Cov}(d\sigma_{\text{imp}}, dS)}{\operatorname{Var}(dS)} < \Delta_{\text{BS}}$. Because this shifts delta uniformly downward for both calls and puts ($\mathcal{V}_{\text{BS}} > 0$), naive $\Delta_{\text{BS}}$ **over-hedges calls** ($\Delta_{\text{BS}} > \Delta_{\text{MV}}$) and **under-hedges puts** ($|\Delta_{\text{BS}}| < |\Delta_{\text{MV}}|$) in *both* directions—leaving a short-option dealer net long spot delta.`,
      },
      pythonSnippet: {
        title: 'Simulating Heston Paths (Full Truncation Euler) & Extracting Implied Vol Skew',
        code: `import numpy as np
from scipy.optimize import brentq
from scipy.stats import norm

def bs_call(S, K, T, r, sig):
    d1 = (np.log(S / K) + (r + 0.5 * sig**2) * T) / (sig * np.sqrt(T))
    d2 = d1 - sig * np.sqrt(T)
    return S * norm.cdf(d1) - K * np.exp(-r * T) * norm.cdf(d2)

def heston_iv_smile(strikes, S0=100.0, T=0.5, r=0.03, v0=0.04, kappa=2.0,
                    theta=0.04, xi=0.5, rho=-0.7, n_paths=40_000, n_steps=100):
    # Note: 2*kappa*theta = 0.16 < xi^2 = 0.25 intentionally violates Feller
    # (typical for equity calibrations), illustrating why full truncation is required.
    rng = np.random.default_rng(7)
    dt = T / n_steps
    logS = np.full(n_paths, np.log(S0))
    v = np.full(n_paths, v0)
    for _ in range(n_steps):
        z1 = rng.standard_normal(n_paths)
        z2 = rho * z1 + np.sqrt(1 - rho**2) * rng.standard_normal(n_paths)
        v_pos = np.maximum(v, 0.0)
        logS += (r - 0.5 * v_pos) * dt + np.sqrt(v_pos * dt) * z1
        v += kappa * (theta - v_pos) * dt + xi * np.sqrt(v_pos * dt) * z2
    ST = np.exp(logS)
    ivs = []
    for K in strikes:
        price = np.exp(-r * T) * np.mean(np.maximum(ST - K, 0.0))
        iv = brentq(lambda s: bs_call(S0, K, T, r, s) - price, 1e-4, 2.0)
        ivs.append(iv)
    return np.array(ivs)

ks = [85, 92, 100, 108, 115]
print("Strikes:", ks)
print("Heston IVs (%):", np.round(100 * heston_iv_smile(ks), 2))`,
        explanation:
          'Uses Lord-Koekkoek-van Dijk full-truncation Euler discretization for Heston with rho = -0.7 (note 2*kappa*theta = 0.16 < xi^2 = 0.25 realistically violates the Feller condition) and inverts Black-Scholes via Brent root-finding to display the downward equity implied vol skew.',
      },
    },
  ],
  quizzes: [
    {
      id: 'm2-q1',
      difficulty: 'Derivation',
      prompt: String.raw`You buy a European call option priced at implied volatility $\sigma_{\text{imp}} = 20\%$ and continuously delta-hedge using Black-Scholes delta computed at $\sigma_{\text{imp}}$ (assume $r = 0$). Over the life of the option, the underlying realizes constant volatility $\sigma_{\text{real}} = 25\%$. What is your exact total P&L at expiration $T$?`,
      options: [
        String.raw`Deterministic constant $C(\sigma=25\%) - C(\sigma=20\%)$ regardless of the spot path.`,
        String.raw`Path-dependent integral $\int_0^T \frac{1}{2}\Gamma^{\text{imp}}(S_t, t)\,S_t^2\,(0.25^2 - 0.20^2)\,dt$, which is always strictly positive.`,
        String.raw`Zero in expectation because the delta hedge removes all exposure to $S_t$.`,
        String.raw`Strictly negative because Theta decay exceeds Gamma gains.`,
      ],
      correctIndex: 1,
      explanation: String.raw`By applying Ito's lemma to $V^{\text{imp}}(S_t, t)$ and substituting the Black-Scholes PDE evaluated at $\sigma_{\text{imp}}$ ($\partial_t V^{\text{imp}} = -\frac{1}{2}\sigma_{\text{imp}}^2 S^2 \Gamma^{\text{imp}}$), the hedged P&L differential is $d\Pi_t = \frac{1}{2}\Gamma^{\text{imp}} S_t^2 (\sigma_{\text{real}}^2 - \sigma_{\text{imp}}^2)\,dt$. Since $\Gamma^{\text{imp}} > 0$ and $0.25^2 > 0.20^2$, every path makes strictly positive money, yet the exact dollar profit depends on how long the spot path spends in the high-Gamma region near the strike $K$.`,
    },
    {
      id: 'm2-q2',
      difficulty: 'QR Interview',
      prompt: String.raw`A market maker sells an ATM call and rebalances delta once per day ($\Delta t = 1/252$), achieving a replication P&L standard deviation of $\$0.40$ per option (assuming zero transaction costs). How often must they rebalance to cut this standard deviation to $\$0.10$?`,
      options: [
        String.raw`4 times per day`,
        String.raw`8 times per day`,
        String.raw`16 times per day`,
        String.raw`2 times per day`,
      ],
      correctIndex: 2,
      explanation: String.raw`Total discrete delta-hedging variance scales linearly with $\Delta t$, so $\operatorname{Std}(\text{P\&L}_T) \propto \sqrt{\Delta t} \propto 1/\sqrt{N}$. Reducing the standard deviation by a factor of $4$ (from $\$0.40$ to $\$0.10$) requires increasing rebalancing frequency by $4^2 = 16\times$, i.e., 16 times per day.`,
    },
    {
      id: 'm2-q3',
      difficulty: 'Derivation',
      prompt: String.raw`In Leland's transaction-cost model, an option has true volatility $\sigma = 20\%$ and half-spread $k = 10\text{ bps} = 0.001$. If you hedge daily ($\Delta t = 1/252$), approximately what is the Leland number $\text{Le} = \sqrt{\frac{8}{\pi}}\frac{k}{\sigma\sqrt{\Delta t}}$ and the ask-side adjusted volatility $\sigma_{\text{ask}}$?`,
      options: [
        String.raw`$\text{Le} \approx 0.127$, $\sigma_{\text{ask}} \approx 21.23\%$`,
        String.raw`$\text{Le} \approx 0.013$, $\sigma_{\text{ask}} \approx 20.13\%$`,
        String.raw`$\text{Le} \approx 0.500$, $\sigma_{\text{ask}} \approx 24.49\%$`,
        String.raw`$\text{Le} \approx 1.270$, $\sigma_{\text{ask}} \approx 30.13\%$`,
      ],
      correctIndex: 0,
      explanation: String.raw`Compute $\sqrt{8/\pi} \approx 1.5958$ and $\sigma\sqrt{\Delta t} = 0.20 / \sqrt{252} \approx 0.01260$. Therefore $\text{Le} \approx 1.5958 \times 0.001 / 0.01260 \approx 0.1267$. The ask-side adjusted volatility is $\sigma_{\text{ask}} = 0.20\sqrt{1 + 0.1267} \approx 21.23\%$.`,
    },
    {
      id: 'm2-q4',
      difficulty: 'Conceptual',
      prompt: String.raw`In the Heston stochastic volatility model, what is the primary effect of making the spot-variance correlation $\rho$ strongly negative (e.g., $\rho = -0.75$) while keeping $\xi > 0$ fixed?`,
      options: [
        String.raw`It shifts the entire implied volatility curve upward uniformly across all strikes.`,
        String.raw`It tilts the implied volatility curve into a downward-sloping skew where low-strike puts have higher implied vol than high-strike calls.`,
        String.raw`It flattens the volatility smile completely back to Black-Scholes.`,
        String.raw`It creates a symmetric U-shaped smile with equal implied vol at $K = 90$ and $K = 110$.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Vol-of-vol $\xi > 0$ creates symmetric kurtosis (smile curvature) because variance fluctuates randomly in both directions. Negative spot-variance correlation $\rho < 0$ links market selloffs with variance surges (left-tail expansion) and rallies with variance compression (right-tail truncation), tilting the smile into a downward-sloping equity skew.`,
    },
  ],
  codeLab: {
    id: 'm2-lab-delta-hedge',
    title: 'Implement Leland Vol & Discrete Delta-Hedging Engine (Exercises 1.4–1.5)',
    repoPath: 'quantlab/projects/p1_delta_hedging_vol/exercises.py',
    objective:
      'Complete `leland_modified_vol` (Exercise 1.4) and `run_discrete_delta_hedge` (Exercise 1.5) in `quantlab/projects/p1_delta_hedging_vol/exercises.py`. Pre-built library equivalents live in `quantlab/core/hedging.py` (`leland_adjusted_volatility` and `simulate_delta_hedging`, verified by `python -m unittest quantlab.tests.test_projects.TestProject1HedgingAndVol -v`). The verification command below directly compares your `exercises.py` output against `solutions.py` (use `py -3` on Windows).',
    starterCode: `import numpy as np
from scipy.stats import norm

from quantlab.data.synthetic_market import simulate_gbm


def leland_modified_vol(sigma: float, dt: float, cost_rate: float) -> float:
    """Exercise 1.4: Leland (1985) short-call modified volatility for one-way cost_rate."""
    # TODO: If cost_rate <= 0 return float(sigma), else sigma * sqrt(1 + Le)
    #       where Le = sqrt(8 / pi) * cost_rate / (sigma * sqrt(dt))
    raise NotImplementedError("Exercise 1.4: Implement Leland's modified volatility.")


def run_discrete_delta_hedge(
    S0: float = 100.0,
    K: float = 100.0,
    T: float = 0.5,
    r: float = 0.03,
    sigma: float = 0.20,
    n_steps: int = 50,
    n_paths: int = 2000,
    cost_rate: float = 0.0,
    use_leland: bool = False,
    seed: int = 42,
) -> dict[str, object]:
    """Exercise 1.5: Simulate self-financing discrete delta-hedging of a short call."""
    # TODO 1: Set dt = T / n_steps and hedging_vol via leland_modified_vol if use_leland and cost_rate > 0
    # TODO 2: Simulate paths using simulate_gbm(s0=S0, mu=r, sigma=sigma, T=T, n_steps=n_steps, n_paths=n_paths, seed=seed)
    # TODO 3: Collect initial call premium at hedging_vol, establish Delta_0, debit init_cost = cost_rate * |Delta_0| * S0
    # TODO 4: Loop steps 1..n_steps-1: grow cash by exp(r*dt), rebalance Delta_t, debit dDelta * S_t + cost_rate * |dDelta| * S_t
    # TODO 5: At maturity T: grow cash, unwind Delta at cost_rate * |Delta| * S_T, settle max(S_T - K, 0)
    # TODO 6: Return dict with keys: pnl, mean_pnl, std_pnl, var_pnl, rmse_pnl,
    #         mean_tx_cost, initial_premium, hedging_vol, dt, n_steps
    raise NotImplementedError("Exercise 1.5: Implement discrete delta-hedging simulator.")
`,
    solutionCode: `import numpy as np
from scipy.stats import norm

from quantlab.data.synthetic_market import simulate_gbm


def _bs_call_price_delta(S: np.ndarray, K: float, tau: float, r: float, sigma: float):
    if tau <= 0.0 or sigma <= 0.0:
        disc_k = K * np.exp(-r * max(tau, 0.0))
        return np.maximum(S - disc_k, 0.0), (S > disc_k).astype(np.float64)
    vol_sqrt_t = sigma * np.sqrt(tau)
    d1 = (np.log(S / K) + (r + 0.5 * sigma**2) * tau) / vol_sqrt_t
    d2 = d1 - vol_sqrt_t
    price = S * norm.cdf(d1) - K * np.exp(-r * tau) * norm.cdf(d2)
    return price, norm.cdf(d1)


def leland_modified_vol(sigma: float, dt: float, cost_rate: float) -> float:
    """Exercise 1.4: Leland (1985) short-call modified volatility for one-way cost_rate."""
    if cost_rate <= 0.0:
        return float(sigma)
    le = np.sqrt(8.0 / np.pi) * cost_rate / (sigma * np.sqrt(dt))
    return float(sigma * np.sqrt(1.0 + le))


def run_discrete_delta_hedge(
    S0: float = 100.0,
    K: float = 100.0,
    T: float = 0.5,
    r: float = 0.03,
    sigma: float = 0.20,
    n_steps: int = 50,
    n_paths: int = 2000,
    cost_rate: float = 0.0,
    use_leland: bool = False,
    seed: int = 42,
) -> dict[str, object]:
    """Exercise 1.5: Simulate self-financing discrete delta-hedging of a short call."""
    dt = T / n_steps
    hedging_vol = (
        leland_modified_vol(sigma, dt, cost_rate)
        if (use_leland and cost_rate > 0.0)
        else float(sigma)
    )
    _, paths = simulate_gbm(
        s0=S0, mu=r, sigma=sigma, T=T, n_steps=n_steps, n_paths=n_paths, seed=seed
    )

    p0, d0 = _bs_call_price_delta(np.array(S0, dtype=np.float64), K, T, r, hedging_vol)
    initial_premium = float(p0)
    delta = np.full(n_paths, float(d0), dtype=np.float64)

    init_cost = cost_rate * np.abs(delta) * S0
    cash = initial_premium - delta * S0 - init_cost
    total_tx_cost = np.array(init_cost, dtype=np.float64, copy=True)

    growth = np.exp(r * dt)
    for step in range(1, n_steps):
        cash *= growth
        s_t = paths[:, step]
        tau = T - step * dt
        _, new_delta = _bs_call_price_delta(s_t, K, tau, r, hedging_vol)
        d_delta = new_delta - delta
        tx_cost = cost_rate * np.abs(d_delta) * s_t
        cash -= d_delta * s_t + tx_cost
        total_tx_cost += tx_cost
        delta = new_delta

    cash *= growth
    s_T = paths[:, -1]
    payoff = np.maximum(s_T - K, 0.0)
    close_cost = cost_rate * np.abs(delta) * s_T
    total_tx_cost += close_cost
    pnl = cash + delta * s_T - close_cost - payoff

    return {
        "pnl": pnl,
        "mean_pnl": float(np.mean(pnl)),
        "std_pnl": float(np.std(pnl, ddof=1)),
        "var_pnl": float(np.var(pnl, ddof=1)),
        "rmse_pnl": float(np.sqrt(np.mean(pnl**2))),
        "mean_tx_cost": float(np.mean(total_tx_cost)),
        "initial_premium": initial_premium,
        "hedging_vol": float(hedging_vol),
        "dt": float(dt),
        "n_steps": int(n_steps),
    }


if __name__ == "__main__":
    res = run_discrete_delta_hedge(n_steps=40, n_paths=500, cost_rate=0.001, use_leland=True, seed=42)
    print(f"hedging_vol={res['hedging_vol']:.4f}, mean_pnl={res['mean_pnl']:+.4f}, std_pnl={res['std_pnl']:.4f}")
`,
    mathHintLatex: String.raw`\text{Cash}_{t+\Delta t} = \text{Cash}_t e^{r\Delta t} - (\Delta_{t+\Delta t} - \Delta_t) S_{t+\Delta t} - k\,|\Delta_{t+\Delta t} - \Delta_t| S_{t+\Delta t}, \quad \sigma_{\text{Le}} = \sigma\sqrt{1 + \sqrt{\frac{8}{\pi}}\frac{k}{\sigma\sqrt{\Delta t}}}`,
    verificationCommand: String.raw`python -c "import numpy as np; from quantlab.projects.p1_delta_hedging_vol import exercises as ex, solutions as sol; a, b = ex.run_discrete_delta_hedge(n_steps=40, n_paths=500, cost_rate=0.001, use_leland=True, seed=42), sol.run_discrete_delta_hedge(n_steps=40, n_paths=500, cost_rate=0.001, use_leland=True, seed=42); assert np.allclose(a['pnl'], b['pnl'], atol=1e-10); print('PASS: mean_pnl =', round(a['mean_pnl'], 4))"`,
  },
};
