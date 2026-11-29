# Project 3: Random Matrix Theory Covariance Cleaning & Almgren-Chriss Execution

## Physics Bridge

| Physics Concept | Quantitative Finance Equivalent |
| --- | --- |
| Wishart random matrix ensemble & Marchenko-Pastur law | Eigenvalue bulk of finite-sample asset correlation matrices ($q = N/T$) |
| Signal modes above bulk edge $\lambda_+ = \sigma^2(1+\sqrt{q})^2$ | True collective market and sector risk factors |
| Spectral denoising (Constant-Residual Eigenvalue Clipping) | Well-conditioned correlation matrix with $\text{Tr}(C)=N$, unit diagonal & PSD |
| Action principle / Euler-Lagrange equation $\ddot{x} = \kappa^2 x$ | Almgren-Chriss optimal liquidation trajectory $x(t)$ |
| Zero-potential geodesic ($\lambda \to 0$) | Constant-rate TWAP execution $x(t) = X(1 - t/T)$ |

## Learning Objectives

1. Compute the Marchenko-Pastur spectral density and bulk edges $\lambda_\pm = \sigma^2(1 \pm \sqrt{N/T})^2$ for high-dimensional return panels.
2. Denoise empirical correlation matrices via Constant-Residual Eigenvalue Clipping while preserving $\text{Tr}(C)=N$, unit diagonal, and positive definiteness, and compare against analytical Ledoit-Wolf shrinkage.
3. Demonstrate out-of-sample variance reduction and condition-number reduction in Global Minimum Variance and turnover-penalized Markowitz portfolios.
4. Derive and verify the analytical Almgren-Chriss liquidation schedule, efficient execution frontier $\mathbb{E}[\text{IS}]$ vs $\sqrt{\text{Var}[\text{IS}]}$, and TWAP limit as $\lambda \to 0$.

## Mathematical Formulation

### Marchenko-Pastur Bulk Spectrum
$$\lambda_\pm = \sigma^2\left(1 \pm \sqrt{\frac{N}{T}}\right)^2, \qquad \rho(\lambda) = \frac{\sqrt{(\lambda_+ - \lambda)(\lambda - \lambda_-)}}{2\pi\sigma^2 q \lambda}$$

### Almgren-Chriss Optimal Trajectory
$$\kappa = \sqrt{\frac{\lambda \sigma^2}{\eta}}, \qquad x(t) = X\frac{\sinh(\kappa(T-t))}{\sinh(\kappa T)}, \qquad v(t) = -\dot{x}(t) = X\kappa\frac{\cosh(\kappa(T-t))}{\sinh(\kappa T)}$$

## Running the Project

```bash
python -m quantlab.projects.p3_rmt_portfolio.project
```

Complete the stubs in `exercises.py` and compare against `solutions.py`.
