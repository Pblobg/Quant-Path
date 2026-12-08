import type { CourseModule } from '../types/course';

export const module4: CourseModule = {
  id: 'module-4',
  number: 4,
  shortTitle: 'RMT & Portfolios',
  title: 'Random Matrix Theory, Eigenportfolios & Institutional Portfolio Construction',
  subtitle:
    'From nuclear Wigner ensembles to the Marchenko-Pastur law, Markowitz noise explosion, RMT spectral clipping vs. Ledoit-Wolf shrinkage, and the Grinold-Kahn Fundamental Law.',
  estimatedHours: 6,
  measureTag: 'P-Measure (Alpha)',
  simulatorId: 'rmt-spectrum',
  simulatorBrief: String.raw`Generate an $N \times T$ synthetic factor-model return panel ($T \ge N + 10$, so $q = N/T < 1$) with $K$ full-rank factors (1 market mode + $K - 1$ Gram-Schmidt orthogonalized sector/style contrast modes), and inspect the empirical correlation eigenvalue histogram against the bulk-variance-adjusted analytical Marchenko-Pastur density $\rho_{\text{MP}}(\lambda)$. Vary asset count $N$, lookback days $T$, factor count $K$, factor strength, and random seed to observe detached outlier spikes above $\lambda_+$ and the 250-day out-of-sample Global Minimum-Variance (GMV) volatility reduction achieved by RMT Constant-Residual Clipping vs. raw sample covariance.`,
  physicsBridge: {
    physicsConcept: 'Wigner Random Matrix Ensembles & Heavy-Nuclei Energy Level Spectra',
    physicsEquationLatex: String.raw`\rho_{\text{MP}}(\lambda) = \frac{1}{2\pi \sigma^2 q \lambda}\sqrt{(\lambda_+ - \lambda)(\lambda - \lambda_-)}, \qquad \lambda_{\pm} = \sigma^2\left(1 \pm \sqrt{q}\right)^2`,
    quantConcept: 'Wishart Sample Covariance Denoising & Markowitz Mean-Variance Optimization',
    quantEquationLatex: String.raw`\mathbf{w}^* = \frac{1}{\gamma}\hat{\Sigma}_{\text{clean}}^{-1}\hat{\boldsymbol{\mu}}, \qquad \text{IR} = \text{IC}\cdot\sqrt{\text{BR}}\cdot\text{TC}`,
    whereAnalogyBreaks: String.raw`In nuclear physics, matrix entries come from a fixed Hamiltonian with a stationary symmetry class (GOE/GUE). In financial correlation matrices, the aspect ratio $q = N/T$ cannot be made arbitrarily small by extending $T$ indefinitely because correlations are non-stationary across macro regimes! Moreover, return distributions have heavy tails (producing spurious large eigenvalues beyond the Gaussian MP edge) and factor exposures rotate over time.`,
  },
  sections: [
    {
      id: 'm4-s1-marchenko-pastur',
      title: '4.1 Wishart Ensembles & the Marchenko-Pastur Law in Financial Correlation Matrices',
      markdownAndMath: String.raw`In the 1950s, Eugene Wigner realized that the spacing of energy levels in complex heavy nuclei could be predicted without knowing the exact nuclear Hamiltonian—by modeling the Hamiltonian as a large symmetric random matrix. Four decades later, physicists Jean-Philippe Bouchaud, Marc Potters, and Plerou-Gopikrishnan-Stanley brought **Random Matrix Theory (RMT)** straight into quantitative portfolio management.

Consider $N$ assets observed over $T$ trading days, standardized to zero mean and unit variance in matrix $X \in \mathbb{R}^{N \times T}$. Even if all $N$ assets are **completely independent Gaussian white noise** (true correlation matrix $C_{\text{true}} = I_N$), the sample correlation matrix

$$E = \frac{1}{T} X X^\top$$

does **not** have all eigenvalues equal to $1$ unless $T \gg N$! In the high-dimensional regime $N, T \to \infty$ with fixed **noise-to-sample aspect ratio** $q = N / T \in (0, 1)$, the eigenvalues of the Wishart matrix $E$ spread out across the **Marchenko-Pastur (MP) bulk**:

$$\rho_{\text{MP}}(\lambda) = \frac{1}{2\pi \sigma^2 q \lambda}\sqrt{(\lambda_+ - \lambda)(\lambda - \lambda_-)}\,\mathbb{I}_{[\lambda_-, \lambda_+]}, \qquad \lambda_{\pm} = \sigma^2\left(1 \pm \sqrt{q}\right)^2$$

Plug in realistic institutional equity numbers: $N = 500$ S&P 500 stocks and $T = 750$ trading days (3 years of daily returns), so $q = 500/750 = 2/3 \approx 0.667$. Even for pure uncorrelated noise ($\sigma^2 = 1$):
- The largest noise eigenvalue reaches $\lambda_+ = (1 + \sqrt{0.667})^2 \approx 3.30$!
- The smallest noise eigenvalue collapses to $\lambda_- = (1 - \sqrt{0.667})^2 \approx 0.034$—nearly **30 times smaller** than truth!

When we inspect the real S&P 500 correlation matrix, **over 90% of its eigenvalues sit squarely inside the Marchenko-Pastur bulk**, indistinguishable from pure random noise! Only a handful of spikes escape above $\lambda_+$:
1. **The Market Mode ($\lambda_1 \gg \lambda_+$):** Almost every component of $\mathbf{v}_1$ has the same positive sign ($\approx 1/\sqrt{N}$), representing the aggregate market beta factor.
2. **Sector & Style Eigenportfolios ($\lambda_2, \dots, \lambda_K > \lambda_+$):** Clean orthogonal long-short portfolios corresponding to Energy vs. Tech, Utilities/Rates, Financials, Value, and Size (via the **BBP phase transition**—a true factor spike only detaches from the MP bulk if its SNR exceeds $\sqrt{q}$).`,
      keyFormulas: [
        {
          label: 'Marchenko-Pastur Spectral Bounds',
          latex: String.raw`\lambda_{\pm} = \sigma_{\text{bulk}}^2\left(1 \pm \sqrt{q}\right)^2, \qquad q = \frac{N}{T}`,
          intuition: 'Any sample eigenvalue below lambda_+ is statistically indistinguishable from finite-sample Wishart noise and must not be trusted.',
        },
        {
          label: 'Baik-Ben Arous-Peche (BBP) Detectability Threshold',
          latex: String.raw`\lambda_{\text{true}} > 1 + \sqrt{q} \implies \lambda_{\text{sample}} \approx \lambda_{\text{true}} + \frac{q\,\lambda_{\text{true}}}{\lambda_{\text{true}} - 1}`,
          intuition: 'A true factor below 1 + sqrt(q) is completely swallowed by the random bulk; even above threshold, sample eigenvalues are biased upward and eigenvectors are rotated away from truth.',
        },
      ],
      pitfallCallout: {
        title: 'Adjusting sigma^2_bulk When Fitting Marchenko-Pastur to Real Markets',
        body: String.raw`If the Market Mode alone absorbs 35% of total variance ($\lambda_1 / N = 0.35$), the remaining $N-1$ noise eigenvalues do NOT have average variance $1$—their exact average noise variance is $\sigma_{\text{bulk}}^2 = \frac{1}{N - K}\!\left(N - \sum_{i=1}^K \lambda_i\right) = \frac{1 - \frac{1}{N}\sum_{i=1}^K \lambda_i}{1 - K/N}$ (which simplifies to the classic Laloux et al. approximation $1 - \frac{1}{N}\sum_{i=1}^K \lambda_i \approx 0.65$ when $K \ll N$). If you forget to scale $\lambda_{\pm}$ by $\sigma_{\text{bulk}}^2$, your MP edge is set too high and you accidentally clip genuine sector factors.`,
      },
      pythonSnippet: {
        title: 'Computing Sample Eigenvalue Spectrum vs. Analytical Marchenko-Pastur Density',
        code: `import numpy as np

def marchenko_pastur_bounds(q: float, sigma2: float = 1.0) -> tuple[float, float]:
    l_minus = sigma2 * (1.0 - np.sqrt(q)) ** 2
    l_plus = sigma2 * (1.0 + np.sqrt(q)) ** 2
    return float(l_minus), float(l_plus)

rng = np.random.default_rng(7)
N, T = 120, 300
q = N / T
# Full rank-3 loadings: 1 market mode + 2 orthogonal zero-sum sector/style contrast modes
# (Disjoint sector dummies summing to all-ones would be collinear with B_mkt, yielding only rank 2!)
f_mkt = rng.normal(0, 0.012, size=(1, T))
f_sec = rng.normal(0, 0.008, size=(2, T))
B_mkt = np.ones((N, 1)) * 0.8
B_sec = np.zeros((N, 2))
B_sec[:60, 0], B_sec[60:, 0] = 1.0, -1.0       # Sector contrast 1 (orthogonal to market)
B_sec[::2, 1], B_sec[1::2, 1] = 0.9, -0.9      # Style contrast 2 (orthogonal to both)
R = B_mkt @ f_mkt + B_sec @ f_sec + rng.normal(0, 0.015, size=(N, T))

corr = np.corrcoef(R)
eigvals = np.linalg.eigvalsh(corr)[::-1]
_, l_max_raw = marchenko_pastur_bounds(q, sigma2=1.0)
sigma2_bulk = float(np.mean(eigvals[3:]))
l_min_adj, l_max_adj = marchenko_pastur_bounds(q, sigma2=sigma2_bulk)
print(f"q={q:.2f}, raw MP edge={l_max_raw:.2f}, adj MP edge={l_max_adj:.2f} (sigma2_bulk={sigma2_bulk:.3f})")
print(f"Top 6 eigvals={np.round(eigvals[:6], 2)}")
print(f"Smallest 3 eigvals={np.round(eigvals[-3:], 3)} (adj MP min={l_min_adj:.3f})")`,
        explanation:
          'Generates a full rank-3 factor return panel (1 market + 2 orthogonal zero-sum contrasts) and confirms that exactly 3 signal eigenvalues ([24.04, 16.82, 15.11]) detach above both the raw (2.66) and bulk-adjusted (1.46) Marchenko-Pastur upper edges while the remaining 117 sit cleanly inside [0.074, 1.46].',
      },
    },
    {
      id: 'm4-s2-markowitz-explosion',
      title: '4.2 Why Markowitz Optimization Is an "Error Maximizer": Spectral Inversion Breakdown',
      markdownAndMath: String.raw`Harry Markowitz's mean-variance portfolio problem maximizes risk-adjusted return:

$$\max_{\mathbf{w}} \; \mathbf{w}^\top \hat{\boldsymbol{\mu}} - \frac{\gamma}{2}\mathbf{w}^\top \hat{\Sigma}\mathbf{w} \implies \mathbf{w}^* = \frac{1}{\gamma}\hat{\Sigma}^{-1}\hat{\boldsymbol{\mu}}$$

Write the sample covariance matrix in its eigenbasis $\hat{\Sigma} = \sum_{k=1}^{N} \hat{\lambda}_k \mathbf{v}_k \mathbf{v}_k^\top$. Then the inverse covariance matrix is:

$$\hat{\Sigma}^{-1} = \sum_{k=1}^{N} \frac{1}{\hat{\lambda}_k} \mathbf{v}_k \mathbf{v}_k^\top$$

Look at the weighting factor $\frac{1}{\hat{\lambda}_k}$! Markowitz optimization **puts the largest portfolio weights on the SMALLEST eigenvalues** $\hat{\lambda}_N \approx \lambda_- = (1 - \sqrt{q})^2$!
- Those tiny eigenvalues are **100% estimation noise**—spurious linear combinations of stocks that happened by pure luck to cancel out over the past $T$ days.
- When you invert $\hat{\Sigma}$, the tiny denominator $1/\hat{\lambda}_N$ blows up estimation error by a factor of $30\times$ to $1000\times$!
- Even for the **Global Minimum-Variance (GMV)** portfolio ($\mathbf{w}_{\text{GMV}} \propto \hat{\Sigma}^{-1}\mathbf{1}$, which doesn't even use noisy return forecasts $\hat{\boldsymbol{\mu}}$!), in the high-dimensional asymptotic limit ($N, T \to \infty$ with $N/T \to q \in (0, 1)$), the ratio of true out-of-sample variance to naive in-sample variance obeys the Wishart law (exact finite-sample expectations for $A \sim \mathcal{W}_N(\Sigma, \nu)$: out-of-sample $\frac{\nu - 1}{\nu - N}$ and in-sample $\frac{\nu - N + 1}{\nu}$, giving $\frac{T - 1}{T - N}$ and $\frac{T - N + 1}{T}$ for zero-mean $\nu = T$, or $\frac{T - 2}{T - N - 1}$ and $\frac{T - N}{T - 1}$ for demeaned $\nu = T - 1$):

$$\frac{\sigma_{\text{out}}^2}{\sigma_{\text{true,opt}}^2} \to \frac{1}{1 - q}, \qquad \frac{\sigma_{\text{in}}^2}{\sigma_{\text{true,opt}}^2} \to 1 - q \implies \frac{\sigma_{\text{out}}}{\sigma_{\text{in}}} \to \frac{1}{1 - q}$$

At $q = 0.8$ ($N = 400$ stocks, $T = 500$ days), your backtest claims your risk is $\sqrt{0.2} = 0.45\times$ of truth while your **realized out-of-sample risk is $5\times$ larger than your backtest predicted**! And at $q \ge 1$ ($N \ge T$), $\hat{\Sigma}$ is strictly singular and non-invertible.`,
      keyFormulas: [
        {
          label: 'Asymptotic Out-of-Sample Variance Inflation of Raw Markowitz',
          latex: String.raw`\frac{\sigma_{\text{out}}^2}{\sigma_{\text{oracle}}^2} \approx \frac{1}{1 - q}, \qquad \frac{\sigma_{\text{out}}}{\sigma_{\text{in}}} \approx \frac{1}{1 - q} \quad (N, T \to \infty,\; q = N/T < 1)`,
          intuition: 'Even with zero alpha estimation error, finite-sample covariance inversion inflates out-of-sample variance by 1/(1-q) while simultaneously understating in-sample risk by (1-q).',
        },
        {
          label: 'Spectral Representation of Optimal Weights',
          latex: String.raw`\mathbf{w}^* = \frac{1}{\gamma}\sum_{k=1}^{N} \frac{\mathbf{v}_k^\top \hat{\boldsymbol{\mu}}}{\hat{\lambda}_k}\,\mathbf{v}_k`,
          intuition: 'Shows transparently how small noise eigenvalues dominate the portfolio unless regularized via RMT clipping or shrinkage.',
        },
      ],
      pitfallCallout: {
        title: 'Never Run Unregularized Markowitz Optimization Directly on Raw Sample Covariances',
        body: String.raw`In live quantitative investing, raw $\hat{\Sigma}^{-1}\hat{\boldsymbol{\mu}}$ produces absurd $+400\% / -380\%$ offsetting positions in nearly identical stocks (e.g., Coke vs. Pepsi) solely to exploit a tiny spurious eigenvalue. Always clean $\hat{\Sigma}$ (RMT clipping, Ledoit-Wolf, or statistical/fundamental factor models) AND constrain gross leverage, single-name max weight, and turnover.`,
      },
      pythonSnippet: {
        title: 'Verifying the Exact 1/(1 - q) Out-of-Sample GMV Variance Explosion',
        code: `import numpy as np

rng = np.random.default_rng(10)
N, T = 100, 150
q = N / T
Sigma_true = np.eye(N)  # True oracle GMV risk^2 = 1/N = 0.01

in_vars, out_vars = [], []
for _ in range(200):
    R = rng.normal(0.0, 1.0, size=(N, T))
    S_hat = (R @ R.T) / T
    inv_S = np.linalg.inv(S_hat)
    w = inv_S @ np.ones(N)
    w /= np.sum(w)
    in_vars.append(float(w @ S_hat @ w))
    out_vars.append(float(w @ Sigma_true @ w))

oracle_var = 1.0 / N
print(f"q = {q:.3f} | Theory out/oracle = {1/(1-q):.2f} | Emp = {np.mean(out_vars)/oracle_var:.2f}")
print(f"Theory in/oracle = {1-q:.2f}  | Emp = {np.mean(in_vars)/oracle_var:.2f}")`,
        explanation:
          'Confirms numerically across 200 Wishart draws that raw sample GMV optimization matches the exact 1/(1-q) out-of-sample variance inflation and (1-q) in-sample underestimation.',
      },
    },
    {
      id: 'm4-s3-rmt-vs-ledoit-wolf',
      title: '4.3 Covariance Denoising: RMT Constant-Residual Clipping, RIE & Ledoit-Wolf Shrinkage',
      markdownAndMath: String.raw`How do institutional quant funds repair $\hat{\Sigma}$ before inverting it? We operate on the correlation matrix $E = D^{-1}\hat{\Sigma} D^{-1}$ (where $D = \operatorname{diag}(\hat{\sigma}_1, \dots, \hat{\sigma}_N)$ preserves each stock's individual volatility), clean its spectrum, and reconstruct $\hat{\Sigma}_{\text{clean}} = D E_{\text{clean}} D$.

**Method 1: RMT Constant-Residual Eigenvalue Clipping (Laloux et al. / Bouchaud-Potters):**
1. Eigendecompose $E = V \operatorname{diag}(\lambda_1, \dots, \lambda_N) V^\top$.
2. Identify the $K$ signal eigenvalues strictly above the adjusted Marchenko-Pastur upper edge $\lambda_+ = \sigma_{\text{bulk}}^2(1 + \sqrt{q})^2$.
3. Keep the $K$ signal eigenvalues untouched, and replace **all** $N - K$ noise eigenvalues inside the bulk with their exact **constant average** so the trace $\operatorname{Tr}(E) = N$ is strictly preserved:
   $$\tilde{\lambda}_k = \begin{cases} \lambda_k, & \lambda_k > \lambda_+ \\ \bar{\lambda}_{\text{noise}} = \frac{1}{N - K}\sum_{j=K+1}^{N} \lambda_j, & \lambda_k \le \lambda_+ \end{cases}$$
4. Reconstruct $E_{\text{clip}} = V \operatorname{diag}(\tilde{\lambda}) V^\top$ and rescale its diagonal back to $1$.

**Method 2: Ledoit-Wolf Linear Shrinkage (2004):**
Shrinks the sample covariance linearly toward a structured target $F$ (typically the scaled identity $\bar{v} I_N$ or constant-correlation matrix) by minimizing the expected Frobenius-norm MSE $\mathbb{E}[\|\hat{\Sigma}_{\text{LW}} - \Sigma_{\text{true}}\|_F^2]$:

$$\hat{\Sigma}_{\text{LW}} = (1 - \delta)\hat{\Sigma} + \delta F, \qquad \delta^* \in [0, 1]$$

Linear shrinkage compresses *all* eigenvalues uniformly toward the grand mean: $\tilde{\lambda}_k = (1-\delta)\lambda_k + \delta\bar{v}$. Notice the trade-off: Ledoit-Wolf slightly biases down the genuine large Market Mode $\lambda_1$, whereas RMT clipping preserves the true factor modes cleanly while flattening the noisy bulk.

**Method 3: Ledoit-Wolf Non-Linear Shrinkage / Optimal Rotational Invariant Estimator (RIE):**
The theoretical gold standard (Bun-Bouchaud-Potters / Ledoit-Péché) applies the exact **Stieltjes transform** of the empirical spectral density to shrink every eigenvalue non-linearly by its exact Bayes-optimal overlap with the true eigenvectors—reducing small eigenvalues' inverse impact without artificially distorting strong factors.`,
      keyFormulas: [
        {
          label: 'RMT Constant-Residual Eigenvalue Clipping',
          latex: String.raw`\tilde{\lambda}_k = \begin{cases}\lambda_k & \text{if } \lambda_k > \lambda_+ \\ \frac{1}{N-K}\sum_{j > K} \lambda_j & \text{if } \lambda_k \le \lambda_+ \end{cases}, \qquad E_{\text{clean}} = V\operatorname{diag}(\tilde{\lambda})V^\top`,
          intuition: 'Preserves trace (total variance) and true macro/sector modes while eliminating the spurious 1/lambda_min explosions from the Wishart noise bulk.',
        },
        {
          label: 'Ledoit-Wolf Optimal Linear Shrinkage',
          latex: String.raw`\hat{\Sigma}_{\text{LW}} = (1 - \delta^*)\hat{\Sigma} + \delta^* \left(\frac{\operatorname{Tr}(\hat{\Sigma})}{N}\right) I_N`,
          intuition: 'Analytically balances bias and variance in Frobenius norm; requires zero manual tuning of the shrinkage intensity delta*.',
        },
      ],
      pitfallCallout: {
        title: 'Rescaling the Diagonal After Spectral Clipping',
        body: String.raw`After replacing noise eigenvalues and reconstructing $E_{\text{raw}} = V \tilde{\Lambda} V^\top$, the diagonal entries $(E_{\text{raw}})_{ii}$ will no longer equal $1.000$ exactly (because the kept factor eigenvectors have non-uniform loadings across stocks). Always normalize $E_{\text{clean}} = \operatorname{diag}(E_{\text{raw}})^{-1/2} E_{\text{raw}} \operatorname{diag}(E_{\text{raw}})^{-1/2}$ before multiplying back by individual volatilities $D$.`,
      },
      pythonSnippet: {
        title: 'RMT Constant-Residual Correlation Denoising in 20 Lines of NumPy',
        code: `import numpy as np

def rmt_clip_correlation(corr: np.ndarray, q: float) -> np.ndarray:
    """Clean a sample correlation matrix via iterative Marchenko-Pastur clipping."""
    eigvals, eigvecs = np.linalg.eigh(corr)
    order = np.argsort(eigvals)[::-1]
    eigvals, eigvecs = eigvals[order], eigvecs[:, order]

    # Iteratively estimate bulk variance sigma2 excluding signal spikes
    sigma2 = 1.0
    for _ in range(5):
        l_plus = sigma2 * (1.0 + np.sqrt(q)) ** 2
        signal_mask = eigvals > l_plus
        if np.all(signal_mask):
            break
        sigma2 = float(np.mean(eigvals[~signal_mask]))

    l_plus = sigma2 * (1.0 + np.sqrt(q)) ** 2
    cleaned = eigvals.copy()
    noise_mask = eigvals <= l_plus
    if np.any(noise_mask):
        cleaned[noise_mask] = np.mean(eigvals[noise_mask])

    E_clean = (eigvecs * cleaned) @ eigvecs.T
    d = np.sqrt(np.diag(E_clean))
    E_clean = E_clean / np.outer(d, d)
    np.fill_diagonal(E_clean, 1.0)
    return E_clean

rng = np.random.default_rng(3)
R = rng.normal(0, 1, size=(80, 120)) + rng.normal(0, 0.8, size=(1, 120))
E_raw = np.corrcoef(R)
E_rmt = rmt_clip_correlation(E_raw, q=80/120)
print("Raw cond number:", round(np.linalg.cond(E_raw), 1),
      "RMT cond number:", round(np.linalg.cond(E_rmt), 1))`,
        explanation:
          'Iteratively estimates bulk variance sigma2, clips bulk eigenvalues to their constant average, restores unit diagonal, and dramatically improves the matrix condition number.',
      },
    },
    {
      id: 'm4-s4-fundamental-law',
      title: '4.4 The Grinold-Kahn Fundamental Law of Active Management & Factor Neutralization',
      markdownAndMath: String.raw`Once you have a cleaned covariance matrix $\hat{\Sigma}_{\text{clean}}$ and cross-sectional alpha forecasts $\boldsymbol{\alpha}$, how much Sharpe ratio (or **Information Ratio**, $\text{IR} = \mathbb{E}[r_{\text{active}}]/\sigma_{\text{active}}$) can you realistically expect?

Richard Grinold (1989) and Clarke-de Silva-Thorley (2002) proved the central scaling law of quantitative asset management—the **Fundamental Law of Active Management**:

$$\text{IR} \approx \text{IC} \cdot \sqrt{\text{BR}} \cdot \text{TC}$$

where:
- **$\text{IC}$ (Information Coefficient):** The cross-sectional correlation between your predicted returns $\hat{\alpha}_i$ and realized future returns $r_i$. In daily equities, an $\text{IC}$ of just **$0.03$ to $0.05$** is world-class!
- **$\text{BR}$ (Breadth):** The number of **statistically independent** bets you make per year. Note the word *independent*! Trading 500 stocks once per year that all share 80% market beta is NOT 500 independent bets unless you neutralize common factors! Conversely, trading 500 market-and-sector-neutral stocks with a 5-day signal horizon ($\sim 50$ independent turnovers/year) gives $\text{BR} \approx 2{,}500$ to $10{,}000$.
- **$\text{TC}$ (Transfer Coefficient):** The correlation between your unconstrained optimal weights $\mathbf{w}^* \propto \Sigma^{-1}\boldsymbol{\alpha}$ and your *actual implemented* weights $\mathbf{w}_{\text{impl}}$ after long-only constraints, position caps, and turnover/cost penalties ($\text{TC} \in [0, 1]$). Long-only funds suffer severe $\text{TC}$ loss ($\sim 0.4$–$0.6$) because they cannot short negative-alpha stocks; market-neutral hedge funds preserve $\text{TC} \approx 0.8$–$0.95$.

**Why This Law Explains Institutional Quant Research:**
Suppose you build a signal with a seemingly tiny $\text{IC} = 0.03$. On a single stock ($\text{BR} = 12$ monthly bets), $\text{IR} \approx 0.03\sqrt{12} \approx 0.10$—completely untradable! Across $N = 1{,}000$ factor-neutral stocks rebalanced weekly ($\text{BR}_{\text{eff}} \approx 10{,}000$, $\text{TC} = 0.8$), the **exact same weak $0.03$ signal** delivers:

$$\text{IR} \approx 0.03 \times \sqrt{10{,}000} \times 0.8 = 2.40!$$

Just like averaging $N$ noisy particle measurements reduces measurement error by $1/\sqrt{N}$, quantitative finance converts tiny per-stock predictive edges into high-Sharpe portfolios through **orthogonal breadth**—which is precisely why factor neutralization ($\mathbf{B}^\top \mathbf{w} = \mathbf{0}$) and clean covariance estimation are indispensable.`,
      keyFormulas: [
        {
          label: 'Generalized Fundamental Law of Active Management',
          latex: String.raw`\text{IR} = \text{IC} \cdot \sqrt{\text{BR}} \cdot \text{TC}, \qquad \text{TC} = \operatorname{Corr}_{\Sigma}\!\left(\mathbf{w}_{\text{impl}},\; \Sigma^{-1}\boldsymbol{\alpha}\right)`,
          intuition: 'Sharpe ratio grows linearly with signal skill (IC) and implementation fidelity (TC), and with the square root of independent bets per year (BR).',
        },
        {
          label: 'Factor-Neutral Constrained QP Optimization',
          latex: String.raw`\max_{\mathbf{w}} \; \mathbf{w}^\top \boldsymbol{\alpha} - \frac{\gamma}{2}\mathbf{w}^\top \hat{\Sigma}_{\text{clean}} \mathbf{w} - \lambda_{\text{tc}}\|\mathbf{w} - \mathbf{w}_{t-1}\|_1 \quad \text{s.t. } \mathbf{1}^\top \mathbf{w} = 0,\; \mathbf{B}^\top \mathbf{w} = \mathbf{0}`,
          intuition: 'Projects out market and sector exposures (B^T w = 0) so your portfolio earns pure idiosyncratic alpha with maximal independent breadth.',
        },
      ],
      pitfallCallout: {
        title: 'Correlated Bets Destroy Effective Breadth (BR != N * Rebalances)',
        body: String.raw`If your signal has 20-day persistence (autocorrelation $\rho_{\text{sig}} = 0.95$) and you rebalance daily across 500 stocks, you do **NOT** have $500 \times 252 = 126{,}000$ independent bets! Rebalancing a slow signal every day repeats nearly the same bet 20 times. Effective breadth must be discounted by both cross-sectional residual correlation and signal autocorrelation.`,
      },
      pythonSnippet: {
        title: 'Closed-Form Factor-Neutral Mean-Variance Portfolio via KKT Projection',
        code: `import numpy as np

def factor_neutral_mvo(alpha: np.ndarray, cov: np.ndarray,
                       exposures: np.ndarray, gamma: float = 2.0) -> np.ndarray:
    """Solve max w'a - (gamma/2) w'Cov w  s.t.  exposures' w = 0 (exact KKT)."""
    # exposures has shape (N, K), e.g., [ones, beta, sector_dummies]
    inv_cov = np.linalg.inv(cov)
    inv_cov_a = inv_cov @ alpha
    inv_cov_B = inv_cov @ exposures
    # Lagrange multiplier: (B' Cov^-1 B) lam = B' Cov^-1 alpha
    lam = np.linalg.solve(exposures.T @ inv_cov_B, exposures.T @ inv_cov_a)
    w = (inv_cov_a - inv_cov_B @ lam) / gamma
    return w

rng = np.random.default_rng(4)
N = 50
B = np.column_stack([np.ones(N), rng.normal(1.0, 0.3, size=N)])  # dollar & beta neutral
cov = np.eye(N) * 0.04 + 0.02 * np.outer(B[:, 1], B[:, 1])
alpha = rng.normal(0.0, 0.01, size=N)
w = factor_neutral_mvo(alpha, cov, B)
print("Dollar exposure:", round(float(B[:, 0] @ w), 10),
      "Beta exposure:", round(float(B[:, 1] @ w), 10))`,
        explanation:
          'Uses the exact KKT Schur-complement formula to compute optimal factor-neutral MVO weights in closed form, verifying zero dollar and zero beta exposure to machine precision.',
      },
    },
  ],
  quizzes: [
    {
      id: 'm4-q1',
      difficulty: 'Derivation',
      prompt: String.raw`You compute a sample correlation matrix of $N = 100$ uncorrelated Gaussian noise assets over $T = 400$ trading days ($q = N/T = 0.25$, $\sigma^2 = 1$). What are the exact Marchenko-Pastur spectral bounds $[\lambda_-, \lambda_+]$?`,
      options: [
        String.raw`$[0.75,\; 1.25]$`,
        String.raw`$[0.25,\; 2.25]$`,
        String.raw`$[0.50,\; 1.50]$`,
        String.raw`$[0.0625,\; 1.5625]$`,
      ],
      correctIndex: 1,
      explanation: String.raw`With $q = 100/400 = 0.25$, we have $\sqrt{q} = 0.5$. The Marchenko-Pastur edges are $\lambda_- = (1 - 0.5)^2 = 0.25$ and $\lambda_+ = (1 + 0.5)^2 = 2.25$. Even with zero true correlation, the largest sample eigenvalue is 9 times larger than the smallest.`,
    },
    {
      id: 'm4-q2',
      difficulty: 'QR Interview',
      prompt: String.raw`You construct a Global Minimum-Variance (GMV) portfolio using the raw unregularized sample covariance matrix of $N = 150$ assets estimated over $T = 200$ days ($q = 0.75$). Relative to the true oracle GMV portfolio variance $\sigma_{\text{oracle}}^2$, what are the expected in-sample and out-of-sample variances?`,
      options: [
        String.raw`In-sample $= 0.75\,\sigma_{\text{oracle}}^2$, out-of-sample $= 1.33\,\sigma_{\text{oracle}}^2$`,
        String.raw`In-sample $= 0.25\,\sigma_{\text{oracle}}^2$, out-of-sample $= 4.00\,\sigma_{\text{oracle}}^2$`,
        String.raw`In-sample $= 1.00\,\sigma_{\text{oracle}}^2$, out-of-sample $= 1.75\,\sigma_{\text{oracle}}^2$`,
        String.raw`In-sample $= 0.50\,\sigma_{\text{oracle}}^2$, out-of-sample $= 2.00\,\sigma_{\text{oracle}}^2$`,
      ],
      correctIndex: 1,
      explanation: String.raw`Under Wishart sampling with $q = N/T = 0.75$, the asymptotic variance ratios ($N, T \to \infty$) are $\sigma_{\text{in}}^2/\sigma_{\text{oracle}}^2 \approx 1 - q = 0.25$ and $\sigma_{\text{out}}^2/\sigma_{\text{oracle}}^2 \approx \frac{1}{1 - q} = 4.00$ (exact finite-sample expectations at $N=150, T=200$: $\frac{T-N+1}{T} = 0.255$ in-sample and $\frac{T-1}{T-N} = 3.98$ out-of-sample for zero-mean $\nu = T$; or $\frac{T-N}{T-1} \approx 0.251$ and $\frac{T-2}{T-N-1} \approx 4.041$ for demeaned $\nu = T - 1$). Realized out-of-sample variance is ~16 times larger than the backtest's in-sample variance (a ~4x ratio in volatility!).`,
    },
    {
      id: 'm4-q3',
      difficulty: 'Conceptual',
      prompt: String.raw`Why does RMT Constant-Residual Eigenvalue Clipping often outperform standard Ledoit-Wolf linear shrinkage toward the identity matrix when estimating equity correlation matrices with a strong Market Mode ($\lambda_1 \gg 1$)?`,
      options: [
        String.raw`RMT clipping sets all off-diagonal correlations to zero.`,
        String.raw`Linear shrinkage toward $I_N$ pulls the genuine Market Mode and sector spikes downward toward 1, whereas RMT clipping leaves statistically significant factor spikes intact and flattens only the noise bulk below $\lambda_+$.`,
        String.raw`RMT clipping requires no eigendecomposition.`,
        String.raw`Ledoit-Wolf cannot handle matrices with $N > T$.`,
      ],
      correctIndex: 1,
      explanation: String.raw`Linear shrinkage $\tilde{\lambda}_k = (1-\delta)\lambda_k + \delta$ applies the same shrinkage weight $\delta$ to every eigenvalue, introducing bias on the genuine market and sector modes. RMT clipping respects the spectral separation predicted by the Marchenko-Pastur law, preserving signal spikes while replacing only the random Wishart bulk with a constant.`,
    },
    {
      id: 'm4-q4',
      difficulty: 'Derivation',
      prompt: String.raw`A market-neutral quant equity strategy achieves an average cross-sectional Information Coefficient of $\text{IC} = 0.04$ with Transfer Coefficient $\text{TC} = 0.75$. According to the Fundamental Law of Active Management, how many effective independent bets per year ($\text{BR}$) are required to target an Information Ratio of $\text{IR} = 2.4$?`,
      options: [
        String.raw`$\text{BR} = 80$`,
        String.raw`$\text{BR} = 1{,}600$`,
        String.raw`$\text{BR} = 6{,}400$`,
        String.raw`$\text{BR} = 3{,}600$`,
      ],
      correctIndex: 2,
      explanation: String.raw`From $\text{IR} = \text{IC}\cdot\sqrt{\text{BR}}\cdot\text{TC}$, we have $\sqrt{\text{BR}} = \frac{\text{IR}}{\text{IC}\cdot\text{TC}} = \frac{2.4}{0.04 \times 0.75} = \frac{2.4}{0.03} = 80$. Squaring gives $\text{BR} = 80^2 = 6{,}400$ independent bets per year.`,
    },
  ],
  codeLab: {
    id: 'm4-lab-rmt-denoising',
    title: 'Implement Marchenko-Pastur Eigenvalue Clipping & Out-of-Sample GMV Evaluator',
    repoPath: 'quantlab/core/rmt_covariance.py',
    objective:
      'Implement iterative Marchenko-Pastur RMT correlation clipping, reconstruct the denoised covariance matrix, and compare out-of-sample GMV realized volatility against raw sample covariance.',
    starterCode: `import numpy as np


def denoise_covariance_rmt(returns: np.ndarray) -> np.ndarray:
    """Clean sample covariance matrix of shape (N, N) from returns of shape (T, N)."""
    # TODO 1: Compute sample std vector D and sample correlation matrix E
    # TODO 2: Eigendecompose E, compute q = N / T, iteratively estimate bulk sigma^2 and lambda_+
    # TODO 3: Replace all eigenvalues <= lambda_+ with their constant average
    # TODO 4: Reconstruct E_clean, normalize diagonal to 1.0, and return diag(D) @ E_clean @ diag(D)
    raise NotImplementedError("Implement RMT covariance denoising")


def gmv_weights(cov: np.ndarray) -> np.ndarray:
    """Return Global Minimum-Variance portfolio weights summing to 1."""
    # TODO: Solve cov @ x = ones and normalize w = x / sum(x)
    raise NotImplementedError("Implement GMV weights")
`,
    solutionCode: `import numpy as np


def denoise_covariance_rmt(returns: np.ndarray) -> np.ndarray:
    """Clean sample covariance matrix of shape (N, N) from returns of shape (T, N)."""
    R = np.asarray(returns, dtype=float)
    T, N = R.shape
    q = N / float(T)
    stds_raw = np.std(R, axis=0, ddof=1)
    const_mask = stds_raw <= 1e-12
    stds = np.where(const_mask, 1e-12, stds_raw)
    centered = R - np.mean(R, axis=0, keepdims=True)
    Z = np.where(const_mask[None, :], 0.0, centered / stds[None, :])
    corr = (Z.T @ Z) / max(T - 1, 1)
    corr = 0.5 * (corr + corr.T)
    np.fill_diagonal(corr, 1.0)

    eigvals, eigvecs = np.linalg.eigh(corr)
    order = np.argsort(eigvals)[::-1]
    eigvals, eigvecs = eigvals[order], eigvecs[:, order]

    sigma2 = 1.0
    for _ in range(6):
        l_plus = sigma2 * (1.0 + np.sqrt(q)) ** 2
        noise_mask = eigvals <= l_plus
        if not np.any(noise_mask):
            break
        sigma2 = float(np.mean(eigvals[noise_mask]))

    l_plus = sigma2 * (1.0 + np.sqrt(q)) ** 2
    cleaned = eigvals.copy()
    noise_mask = eigvals <= l_plus
    if np.any(noise_mask):
        cleaned[noise_mask] = np.mean(eigvals[noise_mask])

    E_clean = (eigvecs * cleaned) @ eigvecs.T
    diag_sqrt = np.sqrt(np.maximum(np.diag(E_clean), 1e-12))
    E_clean = E_clean / np.outer(diag_sqrt, diag_sqrt)
    np.fill_diagonal(E_clean, 1.0)
    return E_clean * np.outer(stds, stds)


def gmv_weights(cov: np.ndarray) -> np.ndarray:
    """Return Global Minimum-Variance portfolio weights summing to 1."""
    ones = np.ones(cov.shape[0], dtype=float)
    raw = np.linalg.solve(cov, ones)
    return raw / np.sum(raw)
`,
    mathHintLatex: String.raw`\lambda_+ = \sigma_{\text{bulk}}^2\left(1 + \sqrt{\frac{N}{T}}\right)^2, \qquad \hat{\Sigma}_{\text{clean}} = D\,E_{\text{clean}}\,D, \qquad \mathbf{w}_{\text{GMV}} = \frac{\hat{\Sigma}^{-1}\mathbf{1}}{\mathbf{1}^\top \hat{\Sigma}^{-1}\mathbf{1}}`,
    verificationCommand: String.raw`python -m unittest quantlab.tests.test_projects.TestProject3RMTAndAlmgrenChriss.test_marchenko_pastur_and_rmt_cleaning_properties -v`,
  },
};
