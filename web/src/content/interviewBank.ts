import type { InterviewProblem } from '../types/course';

export const INTERVIEW_PROBLEMS: InterviewProblem[] = [
  // ===================== STOCHASTIC CALCULUS (4) =====================
  {
    id: 'qr-sc-1',
    category: 'Stochastic Calculus',
    firmStyle: 'Jane Street / Citadel',
    title: 'Exact Expectation of Geometric Brownian Motion Raised to a Power & Volatility Drag',
    question: String.raw`Let $S_t$ follow Geometric Brownian Motion $dS_t = \mu S_t\,dt + \sigma S_t\,dW_t$ with $S_0 = 1$. (a) Compute $\mathbb{E}[S_t^p]$ for any real exponent $p \in \mathbb{R}$. (b) For $\mu = 0$ and $\sigma > 0$, show that $\mathbb{E}[\sqrt{S_t}] < 1$ and explain the financial connection to levered ETFs and volatility drag.`,
    hint: String.raw`Write $S_t^p = \exp\!\left(p(\mu - \frac{1}{2}\sigma^2)t + p\sigma W_t\right)$ and use the Gaussian moment generating function $\mathbb{E}[e^{a Z}] = e^{\frac{1}{2}a^2}$ for $Z \sim \mathcal{N}(0, 1)$, or apply Ito's lemma directly to $f(S) = S^p$.`,
    solution: String.raw`**Method 1 (MGF):** Since $\ln S_t = (\mu - \frac{1}{2}\sigma^2)t + \sigma W_t$ with $W_t \sim \mathcal{N}(0, t)$:
$$\mathbb{E}[S_t^p] = \exp\!\left(p\left(\mu - \frac{1}{2}\sigma^2\right)t + \frac{1}{2}p^2\sigma^2 t\right) = \exp\!\left(\left[p\mu + \frac{1}{2}p(p - 1)\sigma^2\right]t\right)$$

**Method 2 (Ito's Lemma):** For $f(S) = S^p$, $f' = p S^{p-1}$ and $f'' = p(p-1)S^{p-2}$, so
$$d(S_t^p) = \left[p\mu + \frac{1}{2}p(p-1)\sigma^2\right]S_t^p\,dt + p\sigma S_t^p\,dW_t$$
Taking expectations kills the martingale term and gives the ODE $\frac{d}{dt}\mathbb{E}[S_t^p] = [p\mu + \frac{1}{2}p(p-1)\sigma^2]\mathbb{E}[S_t^p]$.

**(b) Concavity & Volatility Drag:** For $\mu = 0$ and $p = 1/2$, $p(p-1) = -1/4 < 0$, so $\mathbb{E}[\sqrt{S_t}] = e^{-\frac{1}{8}\sigma^2 t} < 1$ (Jensen's inequality on concave $S^{1/2}$). By contrast, distinguish the static power payoff $S_t^2$ ($p = 2$, whose log-drift is $2(\mu - \frac{1}{2}\sigma^2) = 2\mu - \sigma^2$ and $\mathbb{E}[S_t^2] = e^{(2\mu + \sigma^2)t}$) from a **continuously (approx. daily) rebalanced $2\times$ leveraged ETF** $L_t$ obeying $dL_t/L_t = 2\,dS_t/S_t$ (assuming $r = 0$; for $r \neq 0$, subtract financing drag $-(2-1)r\,dt = -r\,dt$): its log-drift is $2\mu - \frac{1}{2}(2\sigma)^2 = 2\mu - 2\sigma^2$, so $L_t = S_t^2 e^{-\sigma^2 t}$—suffering an extra $-\sigma^2 t$ compounding drag relative to $S_t^2$ (while keeping $\mathbb{E}[L_t] = e^{2\mu t}$).`,
  },
  {
    id: 'qr-sc-2',
    category: 'Stochastic Calculus',
    firmStyle: 'DE Shaw / Jump Trading',
    title: 'Optional Stopping Theorem for Asymmetric Gambler Ruin & Barrier Hitting Probabilities',
    question: String.raw`A drifted Brownian motion $X_t = \mu t + \sigma W_t$ starts at $X_0 = 0$ (with $\mu \neq 0, \sigma > 0$). Let $\tau = \inf\{t \ge 0 : X_t = a \text{ or } X_t = -b\}$ where $a, b > 0$. Find the exact probability $p = \mathbb{P}(X_\tau = a)$ that $X_t$ hits the upper profit target $a$ before the lower stop-loss $-b$.`,
    hint: String.raw`Find a nonzero constant $\theta$ such that $M_t = e^{\theta X_t}$ is a martingale, then apply the Optional Stopping Theorem $\mathbb{E}[M_\tau] = M_0 = 1$.`,
    solution: String.raw`Apply Ito's lemma to $M_t = e^{\theta X_t}$:
$$dM_t = \left(\theta \mu + \frac{1}{2}\theta^2 \sigma^2\right)M_t\,dt + \theta\sigma M_t\,dW_t$$
For $M_t$ to be a martingale, set the drift to zero:
$$\theta\mu + \frac{1}{2}\theta^2\sigma^2 = 0 \implies \theta = -\frac{2\mu}{\sigma^2}$$
Since $M_{t \wedge \tau}$ is uniformly bounded between $e^{-|\theta|\max(a,b)}$ and $e^{|\theta|\max(a,b)}$, the Optional Stopping Theorem applies rigorously:
$$1 = M_0 = \mathbb{E}[M_\tau] = p\,e^{\theta a} + (1 - p)\,e^{-\theta b}$$
Solving for $p$:
$$p = \frac{1 - e^{-\theta b}}{e^{\theta a} - e^{-\theta b}} = \frac{1 - e^{\frac{2\mu b}{\sigma^2}}}{e^{-\frac{2\mu a}{\sigma^2}} - e^{\frac{2\mu b}{\sigma^2}}}$$
**Sanity Check ($\mu \to 0$):** By L'Hopital's rule, $p \to \frac{b}{a + b}$, recovering the classic driftless Brownian ruin formula.`,
  },
  {
    id: 'qr-sc-3',
    category: 'Stochastic Calculus',
    firmStyle: 'Optiver / SIG',
    title: 'Static Replication of a Log Contract & the VIX Fair Variance Swap Strike',
    question: String.raw`Assume $r = 0$ and continuous asset dynamics $dS_t = \sigma_t S_t\,dW_t^{\mathbb{Q}}$. Show using Ito's lemma that the fair strike of a variance swap $K_{\text{var}} = \frac{1}{T}\mathbb{E}^{\mathbb{Q}}\!\left[\int_0^T \sigma_t^2\,dt\right]$ can be **priced** purely by a static portfolio of out-of-the-money European puts and calls weighted by $1/K^2$, completely independent of the volatility dynamics $\sigma_t$ (and note what is also needed for pathwise replication)!`,
    hint: String.raw`Apply Ito's lemma to $\ln(S_T / S_0)$ to relate $\int_0^T \sigma_t^2\,dt$ to a log-payoff, then apply the Carr-Madan Taylor expansion with integral remainder to $f(S_T) = \ln(S_T/S_0)$ expanded around $S_0$.`,
    solution: String.raw`1. **Ito's Lemma on $\ln S_t$:**
$$d(\ln S_t) = \frac{dS_t}{S_t} - \frac{1}{2}\sigma_t^2\,dt \implies \frac{1}{2}\int_0^T \sigma_t^2\,dt = \int_0^T \frac{dS_t}{S_t} - \ln\!\left(\frac{S_T}{S_0}\right)$$
Taking $\mathbb{E}^{\mathbb{Q}}[\cdot]$ kills the stochastic integral $\int_0^T \frac{dS_t}{S_t}$ (a $\mathbb{Q}$-martingale under $\mathbb{E}^{\mathbb{Q}}[\int_0^T \sigma_t^2\,dt] < \infty$); adding $\frac{S_T - S_0}{S_0}$ (which also has zero $\mathbb{Q}$-expectation since $r = 0$) leaves:
$$K_{\text{var}} = \frac{2}{T}\mathbb{E}^{\mathbb{Q}}\!\left[-\ln\!\left(\frac{S_T}{S_0}\right) + \frac{S_T - S_0}{S_0}\right]$$
2. **Carr-Madan Static Payoff Identity:** For any twice-differentiable payoff $f(S)$ expanded around $S_0$:
$$f(S) = f(S_0) + f'(S_0)(S - S_0) + \int_0^{S_0} f''(K)(K - S)^+\,dK + \int_{S_0}^{\infty} f''(K)(S - K)^+\,dK$$
Choose $f(S) = -\ln(S/S_0) + \frac{S - S_0}{S_0}$. Then $f(S_0) = 0$, $f'(S_0) = 0$, and $f''(K) = \frac{1}{K^2}$! Taking risk-neutral expectations yields the **VIX / Variance Swap fair-strike formula**:
$$K_{\text{var}} = \frac{2}{T}\left[\int_0^{S_0} \frac{P(K)}{K^2}\,dK + \int_{S_0}^{\infty} \frac{C(K)}{K^2}\,dK\right]$$
Note the key distinction: **pricing** $K_{\text{var}}$ uses purely the static OTM option strip (because the zero-cost dynamic leg vanishes under $\mathbb{E}^{\mathbb{Q}}$), whereas **pathwise replication** of $\int_0^T \sigma_t^2\,dt$ requires holding **both** the static log-contract option strip **and** a dynamic delta hedge of $1/S_t$ shares (constant \$1 notional) to reproduce $\int_0^T \frac{dS_t}{S_t}$. This holds for *any* continuous stochastic volatility model (Heston, SABR, local vol)—it breaks when spot has discrete **jumps**.`,
  },
  {
    id: 'qr-sc-4',
    category: 'Stochastic Calculus',
    firmStyle: 'Citadel / Two Sigma',
    title: 'Stochastic Integral Variance & Brownian Motion Correlation',
    question: String.raw`Let $W_t$ be standard Brownian motion. Compute (a) $\operatorname{Var}\!\left(\int_0^T W_t\,dt\right)$ and (b) $\operatorname{Corr}\!\left(W_T,\; \int_0^T W_t\,dt\right)$.`,
    hint: String.raw`Integrate by parts using $d(t W_t) = W_t\,dt + t\,dW_t$ to turn the Riemann integral $\int_0^T W_t\,dt$ into an Ito integral $\int_0^T (T - t)\,dW_t$, then apply Ito isometry.`,
    solution: String.raw`Apply Ito's product rule to $t W_t$:
$$T W_T = \int_0^T W_t\,dt + \int_0^T t\,dW_t \implies I_T := \int_0^T W_t\,dt = \int_0^T (T - t)\,dW_t$$
Now both $W_T = \int_0^T 1\,dW_t$ and $I_T = \int_0^T (T - t)\,dW_t$ are zero-mean Ito integrals with deterministic integrands! By **Ito isometry**:
- **(a) Variance:**
$$\operatorname{Var}(I_T) = \int_0^T (T - t)^2\,dt = \frac{T^3}{3}$$
- **(b) Covariance & Correlation:**
$$\operatorname{Cov}(W_T, I_T) = \int_0^T 1 \cdot (T - t)\,dt = \frac{T^2}{2}$$
$$\operatorname{Corr}(W_T, I_T) = \frac{T^2 / 2}{\sqrt{T}\cdot \sqrt{T^3 / 3}} = \frac{\sqrt{3}}{2} \approx 0.8660$$
Notice the financial intuition: an Asian option's average price $\frac{1}{T}\int_0^T S_t\,dt$ has approximately $1/\sqrt{3} \approx 57.7\%$ of the volatility of terminal price $S_T$ and $\sqrt{3}/2 \approx 86.6\%$ correlation with it.`,
  },

  // ===================== LINEAR ALGEBRA & RMT (4) =====================
  {
    id: 'qr-la-1',
    category: 'Linear Algebra & RMT',
    firmStyle: 'Two Sigma / Citadel',
    title: 'Valid Equicorrelation Matrix Bounds & Exact Eigenvalues',
    question: String.raw`Consider an $N \times N$ equicorrelation matrix $C(\rho)$ with $1$'s on the diagonal and $\rho$ on all off-diagonal entries: $C(\rho) = (1 - \rho)I_N + \rho \mathbf{1}\mathbf{1}^\top$. (a) Find all $N$ eigenvalues of $C(\rho)$ and the exact range of $\rho$ for which $C(\rho)$ is a valid positive semi-definite correlation matrix. (b) Compute $C(\rho)^{-1}$ in closed form.`,
    hint: String.raw`Notice $\mathbf{1}\mathbf{1}^\top$ is a rank-1 matrix with eigenvalue $N$ along $\mathbf{1}$ and $0$ on the $(N-1)$-dimensional orthogonal complement. Use Sherman-Morrison for the inverse.`,
    solution: String.raw`**(a) Eigenvalues & PSD Bounds:**
Since $C(\rho) = (1 - \rho)I_N + \rho \mathbf{1}\mathbf{1}^\top$:
- Along eigenvector $\mathbf{v}_1 = \mathbf{1}/\sqrt{N}$ (the Market Mode):
  $$\lambda_1 = (1 - \rho) + N\rho = 1 + (N - 1)\rho$$
- On the $(N - 1)$-dimensional subspace $\{\mathbf{v} : \mathbf{1}^\top \mathbf{v} = 0\}$:
  $$\lambda_2 = \dots = \lambda_N = 1 - \rho \quad (\text{multiplicity } N - 1)$$
For $C(\rho) \succeq 0$, all eigenvalues must be $\ge 0$:
$$1 - \rho \ge 0 \implies \rho \le 1, \qquad 1 + (N - 1)\rho \ge 0 \implies \rho \ge -\frac{1}{N - 1}$$
Thus $\rho \in \left[-\frac{1}{N-1},\; 1\right]$. For $N = 100$ stocks, average pairwise correlation cannot be lower than $-1/99 \approx -0.0101$!

**(b) Exact Inverse via Sherman-Morrison:**
$$(A + \mathbf{u}\mathbf{v}^\top)^{-1} = A^{-1} - \frac{A^{-1}\mathbf{u}\mathbf{v}^\top A^{-1}}{1 + \mathbf{v}^\top A^{-1}\mathbf{u}}$$
With $A = (1-\rho)I_N$, $\mathbf{u} = \rho\mathbf{1}$, and $\mathbf{v} = \mathbf{1}$ (strictly real for all valid $\rho$, including $\rho < 0$; invertible on the open interval $\rho \in (-\frac{1}{N-1},\; 1)$):
$$C(\rho)^{-1} = \frac{1}{1 - \rho}\left[I_N - \frac{\rho}{1 + (N - 1)\rho}\mathbf{1}\mathbf{1}^\top\right]$$`,
  },
  {
    id: 'qr-la-2',
    category: 'Linear Algebra & RMT',
    firmStyle: 'DE Shaw / Millennium',
    title: 'Condition Number & Noise Amplification in Sample Covariance Inversion',
    question: String.raw`You estimate a sample correlation matrix $E = \frac{1}{T} X X^\top$ from $N = 200$ independent Gaussian assets over $T = 250$ trading days. (a) What is the approximate Marchenko-Pastur condition number $\kappa(E) = \lambda_+ / \lambda_-$? (b) What is the exact rank of $E$ if $T = 150 < N = 200$, and how does Ledoit-Wolf linear shrinkage $(1 - \delta)E + \delta I_N$ fix singularity?`,
    hint: String.raw`Plug $q = N/T = 0.8$ into $\lambda_{\pm} = (1 \pm \sqrt{q})^2$ for part (a). For part (b), use $\operatorname{rank}(X X^\top) = \operatorname{rank}(X) \le \min(N, T)$.`,
    solution: String.raw`**(a) Marchenko-Pastur Condition Number ($q = 200/250 = 0.8$):**
$$\sqrt{q} = \sqrt{0.8} \approx 0.8944$$
$$\lambda_+ = (1 + 0.8944)^2 \approx 3.5889, \qquad \lambda_- = (1 - \sqrt{0.8})^2 \approx 0.01115$$
$$\kappa(E) = \frac{\lambda_+}{\lambda_-} = \left(\frac{1 + \sqrt{q}}{1 - \sqrt{q}}\right)^2 \approx \frac{3.5889}{0.01115} \approx 322!$$
Even though the true correlation matrix is $I_{200}$ (condition number $= 1$), finite sampling inflates the condition number by more than $300\times$!

**(b) Singular Regime ($T = 150 < N = 200$):**
Because $X \in \mathbb{R}^{200 \times 150}$ (and after demeaning, $X\mathbf{1} = \mathbf{0}$), $\operatorname{rank}(E) \le \min(N, T - 1) = 149$. Thus $E$ has at least $51$ **exact zero eigenvalues** and is strictly non-invertible. Ledoit-Wolf shrinkage shifts every eigenvalue via $\tilde{\lambda}_k = (1 - \delta)\lambda_k + \delta \ge \delta > 0$, strictly bounding the minimum eigenvalue away from zero and capping the condition number at $\frac{(1-\delta)\lambda_{\max} + \delta}{\delta}$.`,
  },
  {
    id: 'qr-la-3',
    category: 'Linear Algebra & RMT',
    firmStyle: 'Citadel GQS / Point72',
    title: 'Exact Equivalence of Factor-Neutral MVO and Residualized Alpha',
    question: String.raw`Suppose a portfolio manager holds $N$ stocks with covariance $\Sigma = \sigma_m^2 \boldsymbol{\beta}\boldsymbol{\beta}^\top + D$ (one market factor plus diagonal idiosyncratic variance $D$). Show that maximizing $\mathbf{w}^\top \boldsymbol{\alpha} - \frac{\gamma}{2}\mathbf{w}^\top \Sigma \mathbf{w}$ subject to exact market-beta neutrality $\boldsymbol{\beta}^\top \mathbf{w} = 0$ is algebraically identical to running an unconstrained diagonal portfolio on the **weighted-least-squares beta-residualized alpha** $\tilde{\boldsymbol{\alpha}} = \boldsymbol{\alpha} - \hat{c}\boldsymbol{\beta}$.`,
    hint: String.raw`Notice that whenever $\boldsymbol{\beta}^\top \mathbf{w} = 0$, the market risk term $\sigma_m^2(\boldsymbol{\beta}^\top \mathbf{w})^2$ vanishes identically! Write the Lagrangian and solve for the scalar multiplier $\hat{c}$.`,
    solution: String.raw`Because we constrain $\boldsymbol{\beta}^\top \mathbf{w} = 0$, the quadratic risk simplifies dramatically:
$$\mathbf{w}^\top \Sigma \mathbf{w} = \sigma_m^2 (\boldsymbol{\beta}^\top \mathbf{w})^2 + \mathbf{w}^\top D \mathbf{w} = \mathbf{w}^\top D \mathbf{w}$$
Form the Lagrangian with multiplier $c$ for the neutrality constraint $\boldsymbol{\beta}^\top \mathbf{w} = 0$:
$$\mathcal{L}(\mathbf{w}, c) = \mathbf{w}^\top \boldsymbol{\alpha} - \frac{\gamma}{2}\mathbf{w}^\top D \mathbf{w} - c\,\boldsymbol{\beta}^\top \mathbf{w}$$
Setting $\nabla_{\mathbf{w}}\mathcal{L} = \mathbf{0}$ gives:
$$\mathbf{w}^* = \frac{1}{\gamma} D^{-1}(\boldsymbol{\alpha} - c\boldsymbol{\beta})$$
Enforcing $\boldsymbol{\beta}^\top \mathbf{w}^* = 0$ determines $c$ uniquely:
$$\boldsymbol{\beta}^\top D^{-1}\boldsymbol{\alpha} - c\,\boldsymbol{\beta}^\top D^{-1}\boldsymbol{\beta} = 0 \implies \hat{c} = \frac{\boldsymbol{\beta}^\top D^{-1}\boldsymbol{\alpha}}{\boldsymbol{\beta}^\top D^{-1}\boldsymbol{\beta}}$$
Notice $\hat{c}$ is literally the **Generalized Least Squares (inverse-variance weighted) regression slope** of $\boldsymbol{\alpha}$ on $\boldsymbol{\beta}$! Hence $\mathbf{w}^* = \frac{1}{\gamma}D^{-1}\tilde{\boldsymbol{\alpha}}$ where $\tilde{\boldsymbol{\alpha}} = \boldsymbol{\alpha} - \hat{c}\boldsymbol{\beta}$ is the GLS beta-residualized alpha.`,
  },
  {
    id: 'qr-la-4',
    category: 'Linear Algebra & RMT',
    firmStyle: 'HRT / Tower Research',
    title: 'Positive Definiteness of a 3-Asset Correlation Matrix (Triangular Correlation Bounds)',
    question: String.raw`Stock A and Stock B have correlation $\rho_{AB} = 0.8$. Stock B and Stock C have correlation $\rho_{BC} = 0.8$. What is the exact tightest range of mathematically possible correlations $\rho_{AC}$ between Stock A and Stock C?`,
    hint: String.raw`For a $3 \times 3$ correlation matrix to be positive semi-definite, its determinant must be $\ge 0$: $\det(C) = 1 + 2\rho_{AB}\rho_{BC}\rho_{AC} - \rho_{AB}^2 - \rho_{BC}^2 - \rho_{AC}^2 \ge 0$. Or use geometry on the unit sphere!`,
    solution: String.raw`**Geometric Proof (Fastest in an Interview!):**
Represent standardized zero-mean unit-variance returns as unit vectors on a sphere, so $\rho_{ij} = \cos\theta_{ij}$.
- $\theta_{AB} = \arccos(0.8)$ and $\theta_{BC} = \arccos(0.8)$.
- By the spherical triangle inequality, the angle $\theta_{AC}$ satisfies:
  $$|\theta_{AB} - \theta_{BC}| \le \theta_{AC} \le \theta_{AB} + \theta_{BC}$$
- Minimum angle $\theta_{AC} = 0 \implies \rho_{AC}^{\max} = \cos(0) = 1.0$.
- Maximum angle $\theta_{AC} = 2\theta_{AB} \implies \rho_{AC}^{\min} = \cos(2\theta_{AB}) = 2\cos^2\theta_{AB} - 1 = 2(0.8)^2 - 1 = 0.28$.

**General Formula (from $\det C \ge 0$):**
$$\rho_{AC} \in \left[\rho_{AB}\rho_{BC} - \sqrt{(1 - \rho_{AB}^2)(1 - \rho_{BC}^2)},\;\; \rho_{AB}\rho_{BC} + \sqrt{(1 - \rho_{AB}^2)(1 - \rho_{BC}^2)}\right]$$
Plugging $\rho_{AB} = \rho_{BC} = 0.8$ gives $[0.64 - 0.36,\; 0.64 + 0.36] = [0.28,\; 1.00]$. Notice $\rho_{AC}$ **cannot even be zero or negative**!`,
  },

  // ===================== STATISTICS & ALPHA (4) =====================
  {
    id: 'qr-st-1',
    category: 'Statistics & Alpha',
    firmStyle: 'Two Sigma / WorldQuant',
    title: 'Combining Two Correlated Alpha Signals Optimally',
    question: String.raw`You have two unit-volatility alpha strategy return streams $s_1$ and $s_2$ with individual Sharpe ratios $\text{SR}_1 = 1.5$ and $\text{SR}_2 = 1.0$, and return correlation $\rho = 0.5$. (a) What are the optimal portfolio weights $(w_1, w_2)$ maximizing combined Sharpe? (b) What is the maximum combined Sharpe ratio? (c) For what threshold correlation $\rho^*$ does adding Signal 2 provide **zero** marginal Sharpe improvement (and what happens if $\rho > \rho^*$)?`,
    hint: String.raw`Optimal weights satisfy $\mathbf{w}^* \propto \Sigma^{-1}\boldsymbol{\mu}$ with $\Sigma = \begin{pmatrix}1 & \rho \\ \rho & 1\end{pmatrix}$ and $\boldsymbol{\mu} = (\text{SR}_1, \text{SR}_2)^\top$. The squared optimal Sharpe is $\boldsymbol{\mu}^\top \Sigma^{-1}\boldsymbol{\mu}$.`,
    solution: String.raw`With unit volatilities, $\Sigma^{-1} = \frac{1}{1-\rho^2}\begin{pmatrix}1 & -\rho \\ -\rho & 1\end{pmatrix}$, so:
**(a) Optimal Weights:**
$$w_1^* \propto \text{SR}_1 - \rho\,\text{SR}_2 = 1.5 - 0.5(1.0) = 1.0, \qquad w_2^* \propto \text{SR}_2 - \rho\,\text{SR}_1 = 1.0 - 0.5(1.5) = 0.25$$
So the optimal allocation ratio is **$4 : 1$** ($80\%$ Signal 1, $20\%$ Signal 2).

**(b) Maximum Combined Sharpe:**
$$\text{SR}_{\text{comb}}^2 = \frac{\text{SR}_1^2 + \text{SR}_2^2 - 2\rho\,\text{SR}_1\text{SR}_2}{1 - \rho^2} = \frac{2.25 + 1.00 - 1.50}{0.75} = \frac{1.75}{0.75} = \frac{7}{3} \approx 2.3333$$
$$\text{SR}_{\text{comb}} = \sqrt{7/3} \approx 1.5275$$

**(c) Zero-Marginal-Benefit Threshold & Shorting a Positive-Sharpe Signal:**
Signal 2 gets weight $w_2^* = 0$ precisely when $\text{SR}_2 - \rho^*\,\text{SR}_1 = 0 \implies \rho^* = \frac{\text{SR}_2}{\text{SR}_1} = \frac{1.0}{1.5} = \frac{2}{3}$.
Remarkably, if $\rho > 2/3$ (e.g., $\rho = 0.8$), the optimal weight $w_2^*$ is **strictly negative**! You actually **short** the positive-Sharpe Signal 2 to hedge out the common noise factor shared with Signal 1, pushing combined Sharpe *above* $1.5$!`,
  },
  {
    id: 'qr-st-2',
    category: 'Statistics & Alpha',
    firmStyle: 'Citadel / DE Shaw',
    title: 'Years of Live Track Record Needed to Confirm a Sharpe Ratio of 1.0',
    question: String.raw`Suppose a systematic fund claims a true annualized Sharpe ratio of $\text{SR} = 1.0$ with i.i.d. Gaussian returns. (a) Approximately how many years $T_{\text{yrs}}$ of live trading are required to reject the null hypothesis $H_0: \text{SR} = 0$ at the $95\%$ two-sided confidence level ($|t| \ge 1.96$)? (b) Does sampling the exact same 1-year return track record at 1-minute bars instead of daily bars increase your statistical $t$-statistic?`,
    hint: String.raw`Compute the $t$-statistic of the sample mean $\bar{r}$ over $n$ observations per year for $T_{\text{yrs}}$ years: $t = \frac{\bar{r}}{s/\sqrt{n T_{\text{yrs}}}}$. Watch what happens to $n$!`,
    solution: String.raw`**(a) Required Track Record Length:**
Let $n$ be the number of bars per year (e.g., $n = 252$ daily bars) and $N = n T_{\text{yrs}}$ total bars. Per-bar Sharpe is $\text{SR}_{\text{bar}} = \text{SR}_{\text{ann}} / \sqrt{n}$. The $t$-statistic of the mean return is:
$$t = \frac{\bar{r}}{s / \sqrt{N}} = \text{SR}_{\text{bar}} \cdot \sqrt{n T_{\text{yrs}}} = \left(\frac{\text{SR}_{\text{ann}}}{\sqrt{n}}\right)\sqrt{n T_{\text{yrs}}} = \text{SR}_{\text{ann}}\,\sqrt{T_{\text{yrs}}}$$
For $|t| \ge 1.96$ with $\text{SR}_{\text{ann}} = 1.0$:
$$T_{\text{yrs}} \ge \left(\frac{1.96}{1.0}\right)^2 \approx 3.84 \text{ years!}$$
(Or $\sim 4$ years—and using the exact daily Lo/Mertens SE $\sqrt{(1 + \frac{1}{2}\text{SR}_{\text{bar}}^2)/N}$ gives nearly identical $T_{\text{yrs}} \approx 3.85$ years. Note that $3.84$ years is where an *observed* $\widehat{\text{SR}} = 1.0$ crosses $t = 1.96$, giving only $\sim 50\%$ statistical power when true $\text{SR} = 1.0$; achieving $80\%$ power at two-sided $5\%$ significance requires $(z_{0.975} + z_{0.80})^2 / \text{SR}^2 = (1.96 + 0.84)^2 \approx 7.85$ years!)

**(b) Does Higher-Frequency Sampling Help? NO!**
Notice that $n$ **cancels out completely**! Sampling a 1-year Brownian path at 1-minute bars tells you the **volatility $\sigma$** with extreme precision, but gives **zero extra information about the drift $\mu$** because $\sum \Delta X_i = X_T - X_0$ depends only on the start and end values! To improve drift/Sharpe statistical power, you need longer calendar time $T_{\text{yrs}}$ or more *cross-sectionally independent* strategies—never finer time-slicing of the same path.`,
  },
  {
    id: 'qr-st-3',
    category: 'Statistics & Alpha',
    firmStyle: 'Jane Street / HRT',
    title: 'Errors-in-Variables Attenuation Bias in OLS Regression',
    question: String.raw`Suppose true future returns satisfy $y_t = \beta x_t^* + \varepsilon_t$, where $x_t^*$ is a clean fundamental alpha signal with variance $\sigma_x^2$. In live trading, you only observe a noisy measurement $x_t = x_t^* + u_t$ with independent measurement error $u_t \sim (0, \sigma_u^2)$. What is the probability limit of the OLS slope $\hat{\beta}_{\text{OLS}}$? What if instead the *response* $y_t$ has extra additive noise?`,
    hint: String.raw`Compute $\operatorname{plim}\hat{\beta}_{\text{OLS}} = \frac{\operatorname{Cov}(x_t, y_t)}{\operatorname{Var}(x_t)}$ and compare the two cases.`,
    solution: String.raw`**Case 1: Noise in the Predictor ($x_t = x_t^* + u_t$):**
$$\operatorname{Cov}(x_t, y_t) = \operatorname{Cov}(x_t^* + u_t,\; \beta x_t^* + \varepsilon_t) = \beta \sigma_x^2$$
$$\operatorname{Var}(x_t) = \sigma_x^2 + \sigma_u^2$$
Therefore:
$$\operatorname{plim}_{T \to \infty}\hat{\beta}_{\text{OLS}} = \beta \cdot \frac{\sigma_x^2}{\sigma_x^2 + \sigma_u^2} = \frac{\beta}{1 + \sigma_u^2/\sigma_x^2}$$
This is **attenuation bias**: noisy predictors systematically shrink $\hat{\beta}_{\text{OLS}}$ toward zero even as $T \to \infty$! That is also why regressing $y$ on $x$ vs. $x$ on $y$ yields inconsistent finite-sample hedge ratios ($\hat{\beta}_{y|x} \neq 1/\hat{\beta}_{x|y}$); Total Least Squares (orthogonal regression) removes this bias when the error-variance ratio is $\sigma_\varepsilon^2/\sigma_u^2 = 1$ (for general known ratios, use Deming regression, or Johansen MLE for cointegrated $I(1)$ pairs).

**Case 2: Extra Noise in the Response ($y_t = \beta x_t^* + \varepsilon_t + \eta_t$):**
Adding zero-mean independent noise $\eta_t$ to $y_t$ leaves $\operatorname{Cov}(x_t^*, y_t)$ and $\operatorname{Var}(x_t^*)$ completely unchanged—so $\hat{\beta}_{\text{OLS}}$ remains **unbiased and consistent**, though its standard error increases.`,
  },
  {
    id: 'qr-st-4',
    category: 'Statistics & Alpha',
    firmStyle: 'RenTech / Two Sigma',
    title: 'Optimal Kelly Criterion Betting Fraction & Over-Betting Ruin',
    question: String.raw`You are offered a continuous-time investment with arithmetic excess drift $\mu > 0$ and volatility $\sigma > 0$: $dS_t/S_t = \mu\,dt + \sigma\,dW_t$ (assume $r = 0$). If you allocate a constant fraction $f$ of your wealth $V_t$ to this strategy ($dV_t/V_t = f\mu\,dt + f\sigma\,dW_t$): (a) Find the Kelly fraction $f^*$ that maximizes long-run compound growth rate $g(f) = \lim_{t\to\infty}\frac{1}{t}\ln V_t$. (b) What is your long-run growth rate if you mistakenly over-bet at $f = 2 f^*$ (Full Double Kelly)? (c) Why do quant funds typically trade **Half-Kelly** ($f = \frac{1}{2}f^*$)?`,
    hint: String.raw`Apply Ito's lemma to $\ln V_t$ to obtain the quadratic growth function $g(f) = f\mu - \frac{1}{2}f^2\sigma^2$, then maximize with respect to $f$.`,
    solution: String.raw`**(a) Optimal Kelly Fraction:**
By Ito's lemma, $d(\ln V_t) = \left(f\mu - \frac{1}{2}f^2\sigma^2\right)dt + f\sigma\,dW_t$. By the Strong Law of Large Numbers ($W_t/t \to 0$ a.s.), the long-run compound growth rate is the parabola:
$$g(f) = f\mu - \frac{1}{2}f^2\sigma^2$$
Setting $g'(f) = \mu - f\sigma^2 = 0$ yields the **Kelly leverage fraction**:
$$f^* = \frac{\mu}{\sigma^2} = \frac{\text{SR}}{\sigma}, \qquad g(f^*) = \frac{\mu^2}{2\sigma^2} = \frac{1}{2}\text{SR}^2$$

**(b) Double Kelly ($f = 2f^*$):**
$$g(2f^*) = 2\frac{\mu^2}{\sigma^2} - \frac{1}{2}\left(4\frac{\mu^2}{\sigma^4}\right)\sigma^2 = 0!$$
Betting twice Kelly delivers **zero long-run compound growth** with **$4\times$ the variance of Full Kelly** and **$16\times$ the variance of Half-Kelly** ($4\times$ its volatility/std, since variance scales as $f^2$), and betting *any* fraction $f > 2f^*$ causes **almost-sure asymptotic bankruptcy** ($V_t \to 0$ a.s.) even on a positive-alpha strategy!

**(c) Why Half-Kelly ($f = \frac{1}{2}f^*$):**
Plug $f = \frac{1}{2}f^*$ into the parabola:
$$g\!\left(\frac{1}{2}f^*\right) = \frac{3}{4}g(f^*), \qquad \operatorname{Var}\!\left(\frac{1}{2}f^*\right) = \frac{1}{4}\operatorname{Var}(f^*)$$
Half-Kelly captures **$75\%$ of the maximum possible compound growth** while cutting variance by **$75\%$** (and volatility by $50\%$), providing massive protection against overestimating $\mu$!`,
  },

  // ===================== ML IN FINANCE (3) =====================
  {
    id: 'qr-ml-1',
    category: 'ML in Finance',
    firmStyle: 'Two Sigma / Citadel',
    title: 'Diagnosing a Suspiciously High Backtest Sharpe (The Leakage Checklist)',
    question: String.raw`A junior researcher presents a daily US equity ML model predicting 5-day forward returns using 40 technical and fundamental features trained with Random Forests and 5-fold cross-validation. It shows an OOS Sharpe of $4.8$ and $R^2 = 0.22$. Without running any code, identify the **five most likely sources of leakage or methodological flaws** you would inspect immediately.`,
    hint: String.raw`Think systematically across the entire pipeline: universe selection, feature scaling, timestamp alignment, cross-validation splits on overlapping 5-day targets, and execution assumptions.`,
    solution: String.raw`An $R^2 = 0.22$ ($\text{IC} \approx 0.47$!) on daily 5-day equity returns is roughly $10\times$ higher than institutional reality—a near-certain methodological bug. The five primary suspects are:
1. **Overlapping Target Leakage in 5-Fold CV:** Adjacent 5-day targets share 4/5 daily returns. Shuffled or unpurged K-Fold lets Random Forests memorize nearby timestamps directly from training labels. Fix: Purged & Embargoed Walk-Forward CV.
2. **Survivorship & Point-in-Time (Restated Fundamental) Bias:** Training on today's S&P 500 constituents excludes delisted bankruptcies; using Compustat quarterly fundamentals aligned to *fiscal period end* rather than *SEC filing publication date* leaks earnings weeks ahead of release.
3. **Global Feature Normalization & Outlier Leakage:** Fitting StandardScaler, PCA, or missing-value imputation on the entire history leaks future regimes. Fix: strictly causal date-by-date cross-sectional Rank-Gauss.
4. **Same-Bar Execution / Split-Adjustment Lookahead:** Computing signals from Close $t$ and earning Close-to-Close return $t$ (or trading illiquid microcaps at midpoint with zero spread/impact). Fix: strict 1-bar causal lag + future-shock invariance unit test.
5. **Corporate Action / Microcap Liquidity Artifacts:** Unadjusted splits or penny-stock bid-ask bounce producing massive fake reversal returns that disappear under realistic liquidity filters and transaction costs.`,
  },
  {
    id: 'qr-ml-2',
    category: 'ML in Finance',
    firmStyle: 'DE Shaw / Point72 Cubist',
    title: 'Ridge Regression vs. LASSO Under Strongly Collinear Alpha Factors',
    question: String.raw`Suppose you have two nearly identical noisy alpha features $x_1 = z + \epsilon_1$ and $x_2 = z + \epsilon_2$ (with $\operatorname{Corr}(x_1, x_2) = 0.98$), and true return $y = \beta z + \eta$. Compare how **Ridge ($L_2$)** and **LASSO ($L_1$)** behave on $(x_1, x_2)$ as regularization increases, and explain why Ridge (or Elastic Net) is usually preferred for combining collinear financial signals.`,
    hint: String.raw`Write the penalty contours ($\beta_1^2 + \beta_2^2$ vs. $|\beta_1| + |\beta_2|$) for fixed total weight $\beta_1 + \beta_2 = c$, and evaluate the variance of the combined predictor $\hat{\beta}_1 x_1 + \hat{\beta}_2 x_2$.`,
    solution: String.raw`To keep total exposure to the true signal $z$ fixed at $\beta_1 + \beta_2 = c > 0$:
- **Ridge ($L_2$ penalty $\beta_1^2 + \beta_2^2$):** Strictly convex! Minimized uniquely at the **equal average** $\beta_1 = \beta_2 = c/2$. Look at the predictor noise variance:
  $$\operatorname{Var}\!\left(\frac{c}{2}(x_1 + x_2)\right) = c^2\left(\sigma_z^2 + \frac{\sigma_\epsilon^2}{2}\right)$$
  Ridge automatically averages collinear features, **cutting measurement noise variance in half** (and by $1/K$ across $K$ correlated signals)!
- **LASSO ($L_1$ penalty $|\beta_1| + |\beta_2|$):** Flat along the simplex $\beta_1 + \beta_2 = c$ ($\beta_1, \beta_2 \ge 0$)! Because of random sample fluctuations, LASSO arbitrarily picks ONE feature ($\hat{\beta}_1 = c, \hat{\beta}_2 = 0$) and zeros out the other—doubling the idiosyncratic noise variance to $c^2(\sigma_z^2 + \sigma_\epsilon^2)$ and causing unstable feature flipping across rolling walk-forward folds!
- **Quant Takeaway:** Use **Ridge** when combining dense correlated signals for variance reduction; use **Elastic Net** ($\alpha L_1 + (1-\alpha)L_2$) if you also need sparsity among hundreds of unrelated junk features.`,
  },
  {
    id: 'qr-ml-3',
    category: 'ML in Finance',
    firmStyle: 'Citadel / Jump Trading',
    title: 'Non-Linearity vs. Sample Size: Why Cross-Sectional Loss Weighting Breaks Standard MSE',
    question: String.raw`You train a pooled panel regression / GBDT across 10 years of daily US equities ($T = 2{,}520$ days, $N = 500$ stocks) minimizing standard global MSE $\sum_{t,i} (r_{i,t+1} - \hat{y}_{i,t})^2$ on cross-sectionally standardized features. Suppose market volatility during the 2020 COVID crash was $5\times$ higher than normal days. How much larger are a COVID crash day's gradient magnitude and squared-loss / variance weight compared to a normal day, and how do you fix the loss function?`,
    hint: String.raw`Compare the first derivative $\partial L/\partial \hat{y} = -2(r_{i,t+1} - \hat{y}_{i,t}) \propto \sigma_t$ with squared loss / OLS estimator variance $r_{i,t+1}^2 \propto \sigma_t^2$ (and GBDT split gain $G^2/(H+\lambda) \propto r^2$).`,
    solution: String.raw`Distinguish first-derivative magnitude from squared-loss / variance weight:
- The raw **gradient magnitude** $|\partial L / \partial \hat{y}| = 2|r - \hat{y}| \propto \sigma_t$ is **$5\times$ larger** on a crash day (for standardized features $X_t$).
- The **squared loss**, **OLS estimator variance contribution** (and GBDT split gain $G^2/(H+\lambda)$) scale as $r^2 \propto \sigma_t^2$, which is **$5^2 = 25\times$ larger**!
- Consequently, a 2-month crisis regime ($\sim 40$ days) contributes roughly **$40 \times 25 = 1{,}000$ normal-day equivalents** of squared-loss / variance weight—i.e., $1{,}000 / (1{,}000 + 2{,}480) \approx \mathbf{28.7\%}$ of the entire 10-year dataset's variance weight (despite being only $40/2{,}520 = 1.6\%$ of trading days!). Both Ridge and GBDTs end up overfitting crisis-specific market beta moves while under-weighting normal regimes.

**Institutional Fixes:**
1. **Cross-Sectional Demeaning / Factor Residualization:** Replace raw returns $r_{i,t+1}$ with market- and sector-neutral residual returns $\tilde{r}_{i,t+1} = r_{i,t+1} - \hat{\beta}_i r_{m,t+1}$ so market crashes don't dominate the target.
2. **Volatility-Scaled Targets (or Inverse-Variance Sample Weights):** Predict $y_{i,t} = \tilde{r}_{i,t+1} / \hat{\sigma}_{i,t}$ (using strictly trailing volatility $\hat{\sigma}_{i,t}$), or cross-sectionally rank-normalize targets per date $t$ so every trading day contributes **exact equal weight** to the empirical risk objective—directly aligning the training loss with daily Rank IC / ICIR.`,
  },

  // ===================== MARKET MICROSTRUCTURE (3) =====================
  {
    id: 'qr-mm-1',
    category: 'Market Microstructure',
    firmStyle: 'Jane Street / Optiver / HRT',
    title: 'Adverse Selection & Zero-Profit Bid-Ask Spread (Glosten-Milgrom Model)',
    question: String.raw`A stock's true terminal value $V$ is either $\$100$ or $\$110$ with equal prior probability $1/2$. Fraction $\pi = 0.20$ of incoming market orders come from **informed traders** who know $V$ with certainty (they buy if $V = 110$, sell if $V = 100$). The remaining $1 - \pi = 0.80$ are **noise traders** who buy or sell with probability $1/2$ each. A competitive risk-neutral market maker posts an Ask price $A$ and Bid price $B$ to break even in expectation on every trade. Compute the exact zero-profit $A$, $B$, and bid-ask spread $A - B$.`,
    hint: String.raw`Zero expected profit on a customer buy order means the Ask price must equal the posterior expectation $A = \mathbb{E}[V \mid \text{Buy}]$. Apply Bayes' theorem!`,
    solution: String.raw`For a competitive risk-neutral market maker, the Ask price must equal the fair value *conditional on receiving a buy order* (accounting for adverse selection!):
$$A = \mathbb{E}[V \mid \text{Buy}] = 110 \cdot \mathbb{P}(V = 110 \mid \text{Buy}) + 100 \cdot \mathbb{P}(V = 100 \mid \text{Buy})$$
Compute the likelihoods of a Buy order:
- $\mathbb{P}(\text{Buy} \mid V = 110) = \pi \cdot 1 + (1 - \pi) \cdot \frac{1}{2} = 0.20 + 0.40 = 0.60$
- $\mathbb{P}(\text{Buy} \mid V = 100) = \pi \cdot 0 + (1 - \pi) \cdot \frac{1}{2} = 0.40$
- Unconditional $\mathbb{P}(\text{Buy}) = \frac{1}{2}(0.60) + \frac{1}{2}(0.40) = 0.50$.

By Bayes' theorem:
$$\mathbb{P}(V = 110 \mid \text{Buy}) = \frac{0.60 \times 0.5}{0.50} = 0.60 = \frac{1 + \pi}{2}$$
Therefore:
$$A = 110(0.60) + 100(0.40) = \$106.00$$
By symmetry, conditional on a Sell order, $\mathbb{P}(V = 100 \mid \text{Sell}) = 0.60$, giving:
$$B = 100(0.60) + 110(0.40) = \$104.00$$
The equilibrium **adverse-selection bid-ask spread** is $A - B = \$2.00 = \pi(V_{\text{high}} - V_{\text{low}})$—strictly positive even with zero operational cost and zero risk aversion!`,
  },
  {
    id: 'qr-mm-2',
    category: 'Market Microstructure',
    firmStyle: 'Jump Trading / Citadel Securities',
    title: 'No-Arbitrage Bounds on Permanent vs. Transient Price Impact',
    question: String.raw`Suppose a naive market-impact simulator models permanent price impact as a **nonlinear power law** of instantaneous selling rate $v_t = -\dot{x}_t$ ($v_t > 0$ sells, $v_t < 0$ buys): $dS_t = -\gamma\, \operatorname{sign}(v_t) |v_t|^p\,dt + \sigma\,dW_t$ with $p \neq 1$ (say $p = 0.5$ or $p = 2$). Prove that any permanent impact exponent $p \neq 1$ allows **price-manipulation quasi-arbitrage (strictly positive expected round-trip profit)**!`,
    hint: String.raw`Construct a zero-net-position round trip: buy $X$ shares slowly at speed $v_1 = X/T_1$ ($v_t = -v_1 < 0$), then sell $X$ shares quickly at speed $v_2 = X/T_2$ ($v_t = +v_2 > 0$) (or vice versa), and compare the price pushed up vs. pushed down.`,
    solution: String.raw`Consider a zero-net-inventory round trip over $[0, T_1 + T_2]$: buy $X$ shares at constant speed $v_1 = X/T_1$ (so $v_t = -v_1 < 0$ in the SDE), then sell $X$ shares at constant speed $v_2 = X/T_2$ (so $v_t = +v_2 > 0$).
- **Permanent price change during buying:** $\Delta S_{\text{up}} = -\gamma(-1) v_1^p T_1 = +\gamma X^p T_1^{1 - p}$.
- **Permanent price change during selling:** $\Delta S_{\text{down}} = -\gamma(+1) v_2^p T_2 = -\gamma X^p T_2^{1 - p}$.

For the expected average buy price $\mathbb{E}[\bar{S}_{\text{buy}}] = S_0 + \frac{1}{2}\Delta S_{\text{up}}$ and average sell price $\mathbb{E}[\bar{S}_{\text{sell}}] = S_0 + \Delta S_{\text{up}} + \frac{1}{2}\Delta S_{\text{down}}$, the expected round-trip profit is:
$$\mathbb{E}[\text{P\&L}] = X(\mathbb{E}[\bar{S}_{\text{sell}}] - \mathbb{E}[\bar{S}_{\text{buy}}]) = \frac{1}{2}X(\Delta S_{\text{up}} + \Delta S_{\text{down}}) = \frac{1}{2}\gamma X^{p+1}\left(T_1^{1-p} - T_2^{1-p}\right)$$
- If $p < 1$ (concave permanent impact): buy **slowly** ($T_1 \gg T_2$) to push the price way up, then dump **fast** ($T_2$ small) with smaller downward impact $\implies$ strictly positive expected profit!
- If $p > 1$ (convex permanent impact): buy **fast** ($T_1 \ll T_2$) and sell **slowly** $\implies$ strictly positive expected profit!
- *(Precision note: when $\sigma > 0$, any single round trip still carries Brownian volatility risk, so this is a **positive-EV quasi-arbitrage / price manipulation** whose Sharpe ratio scales as $X^p \to \infty$, not a riskless deterministic payoff.)*
- **Only $p = 1$ (linear permanent impact)** makes $\Delta S_{\text{up}} + \Delta S_{\text{down}} = \gamma X - \gamma X = 0$ path-independent and free of price-manipulation arbitrage (Huberman & Stanzl, 2004)! That is why real markets reconcile concave square-root meta-order impact with no-arbitrage via **transient power-law decay kernels** (Bouchaud propagator model).`,
  },
  {
    id: 'qr-mm-3',
    category: 'Market Microstructure',
    firmStyle: 'HRT / Virtu / Citadel Securities',
    title: 'Optimal Passive Limit Order Placement & Queue Position Trade-Off (Avellaneda-Stoikov Intuition)',
    question: String.raw`You are executing a buy order for 100 shares on a limit order book with bid $\$100.00$, ask $\$100.01$ (1-cent tick), and fill intensity decaying exponentially with distance $\delta$ from mid-price: $\lambda(\delta) = A e^{-k\delta}$. A market maker wants to quote a passive limit bid at $p_b = m - \delta$ to maximize expected profit per unit time $\delta \cdot \lambda(\delta)$ (ignoring inventory risk for a moment). (a) Find the optimal half-spread $\delta^*$. (b) How does holding a **large positive inventory** $q > 0$ shift your optimal bid and ask quotes in Avellaneda-Stoikov?`,
    hint: String.raw`Differentiate $f(\delta) = \delta A e^{-k\delta}$ with respect to $\delta$ for part (a). For part (b), recall the reservation price $r(s, q, t) = s - q\gamma\sigma^2(T - t)$.`,
    solution: String.raw`**(a) Optimal Risk-Neutral Half-Spread:**
Maximize expected profit rate $\pi(\delta) = \delta \cdot A e^{-k\delta}$:
$$\pi'(\delta) = A e^{-k\delta}(1 - k\delta) = 0 \implies \delta^* = \frac{1}{k}$$
Notice the clean intuition: $k$ measures the price-elasticity of order flow. In liquid, competitive markets where stepping back 1 tick kills your fill rate ($k$ large), the optimal markup $\delta^* = 1/k$ is tight; in illiquid markets ($k$ small), you demand a wider spread.

**(b) Inventory Skewing (Avellaneda-Stoikov, 2008):**
With risk aversion $\gamma$, volatility $\sigma$, and remaining horizon $T - t$, holding long inventory $q > 0$ exposes you to inventory variance. You shift your indifference (**reservation**) mid-price **downward**:
$$r(s, q, t) = s - q\gamma\sigma^2(T - t)$$
and quote symmetrically around $r$ (with optimal total spread $\delta_a + \delta_b = \gamma\sigma^2(T-t) + \frac{2}{\gamma}\ln(1 + \gamma/k)$). Shifting both quotes down makes your **ask more aggressive** (encouraging buyers to take inventory off your hands) and your **bid more passive** (discouraging further unwanted buys), turning your inventory $q_t$ into a mean-reverting OU-like process around zero.`,
  },
];
