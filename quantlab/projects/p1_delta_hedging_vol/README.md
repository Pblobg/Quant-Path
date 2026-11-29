# Project 1: Black-Scholes Diffusion, Heston Volatility Smile & Discrete Delta-Hedging

## Physics Bridge

| Physics Concept | Quantitative Finance Equivalent |
| --- | --- |
| 1D Heat / Diffusion Equation | Black-Scholes-Merton pricing PDE in log-spot coordinates |
| Diffusivity $D = \frac{1}{2}\sigma^2$ | Instantaneous return variance |
| Fluctuating stochastic diffusivity | Heston Cox-Ingersoll-Ross stochastic volatility field $v_t$ |
| Discrete-time Euler error $O(\Delta t)$ | Replication variance of frictionless discrete delta-hedging |
| Dissipative friction / hysteresis | Proportional bid-ask transaction costs scaling as $O(1/\sqrt{\Delta t})$ |
| Renormalized effective diffusivity | Leland's (1985) modified volatility $\sigma_{\text{Leland}} = \sigma\sqrt{1 + \text{Le}}$ |

## Learning Objectives

1. Diagnose departures from Gaussian Brownian motion (excess kurtosis, Student-$t$ tail exponent $\nu$, volatility clustering in $|r_t|$ ACF, and asymmetric leverage correlation).
2. Price European options analytically via Black-Scholes, compute Greeks ($\Delta, \Gamma, \Theta, \mathcal{V}$), verify put-call parity, and invert prices for implied volatility using Brent's root-finder.
3. Price options under Heston stochastic volatility via Lewis (2001) Fourier inversion (`np.trapezoid`) and observe the negative-$\rho$ implied volatility skew.
4. Prove numerically that frictionless discrete delta-hedging variance decays as $O(\Delta t)$, whereas proportional transaction costs cause unadjusted hedging errors to diverge as $\Delta t \to 0$ unless mitigated via Leland's modified volatility.

## Mathematical Formulation

### Black-Scholes & Greeks
$$d_1 = \frac{\ln(S/K) + (r + \frac{1}{2}\sigma^2)T}{\sigma\sqrt{T}}, \qquad d_2 = d_1 - \sigma\sqrt{T}$$
$$C = S\Phi(d_1) - K e^{-rT}\Phi(d_2), \qquad \Delta_C = \Phi(d_1), \qquad \Gamma = \frac{\phi(d_1)}{S\sigma\sqrt{T}}$$

### Leland's Modified Volatility
With one-way proportional cost rate $c$ and rebalancing interval $\Delta t$:
$$\text{Le} = \sqrt{\frac{8}{\pi}} \frac{c}{\sigma \sqrt{\Delta t}}, \qquad \sigma_{\text{Leland}} = \sigma \sqrt{1 + \text{Le}}$$

## Running the Project

```bash
python -m quantlab.projects.p1_delta_hedging_vol.project
```

Complete the stubs in `exercises.py` and compare against `solutions.py`.
