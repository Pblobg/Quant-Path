# Project 2: Ornstein-Uhlenbeck Mean Reversion, ADF Testing & 2D Kalman Stat-Arb

## Physics Bridge

| Physics Concept | Quantitative Finance Equivalent |
| --- | --- |
| Overdamped Langevin particle in harmonic potential $U(x) = \frac{1}{2}\kappa(x-\theta)^2$ | Ornstein-Uhlenbeck cointegrated spread $u_t$ |
| Relaxation half-life $\tau_{1/2} = \ln(2)/\kappa$ | Expected mean-reversion holding horizon |
| Equilibrium thermal variance $\sigma^2/(2\kappa)$ | Stationary spread variance |
| Recursive Bayesian state estimation (Kalman filter) | Online tracking of time-varying intercept & hedge ratio $[\alpha_t, \beta_t]^T$ |
| Standardized prediction residual (innovation) | Causal trading z-score $z_t = e_t / \sqrt{F_t}$ |

## Learning Objectives

1. Calibrate Ornstein-Uhlenbeck parameters $(\kappa, \theta, \sigma)$ and half-life $\tau_{1/2} = \ln(2)/\kappa$ via exact discrete-time Gaussian MLE.
2. Implement the Augmented Dickey-Fuller (ADF) unit-root test from scratch with AIC lag selection and MacKinnon critical values.
3. Implement a 2D Linear Kalman Filter with Joseph-form covariance updates to track a drifting hedge ratio $\beta_t$, and quantify its tracking advantage over static OLS.
4. Backtest a strictly causal, dollar-neutral statistical arbitrage strategy net of proportional bid-ask transaction costs.

## Mathematical Formulation

### Exact OU Transition & Half-Life
$$X_{t+\Delta t} = \theta + (X_t - \theta)e^{-\kappa \Delta t} + \sigma\sqrt{\frac{1 - e^{-2\kappa\Delta t}}{2\kappa}} Z_t, \qquad \tau_{1/2} = \frac{\ln 2}{\kappa}$$

### 2D Linear Kalman Filter
$$\theta_t = \theta_{t-1} + w_t \quad (w_t \sim \mathcal{N}(0, Q)), \qquad y_t = [1, x_t]\theta_t + v_t \quad (v_t \sim \mathcal{N}(0, R))$$
$$e_t = y_t - H_t \hat{\theta}_{t|t-1}, \qquad F_t = H_t P_{t|t-1} H_t^T + R, \qquad z_t = \frac{e_t}{\sqrt{F_t}}$$

## Running the Project

```bash
python -m quantlab.projects.p2_ou_kalman_stat_arb.project
```

Complete the stubs in `exercises.py` and compare against `solutions.py`.
