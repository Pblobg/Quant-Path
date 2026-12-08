<img src="assets/icon.svg" width="64" height="64" alt="QuantPath Logo">

# QuantPath

**Interactive Quantitative Finance Learning Platform & Institutional Research Lab** — built for Physics, Mathematics, and Engineering students preparing for Quantitative Researcher (QR) and Quantitative Trader (QT) roles.

QuantPath combines:
1. **Interactive Web Lab (`web/`)**: A React + TypeScript + KaTeX curriculum with 6 interactive real-time simulators (stylized facts & stochastic processes, discrete delta hedging, Ornstein–Uhlenbeck / Kalman stat-arb, RMT covariance spectrum, Purged & Embargoed K-Fold ML CV leakage, and Almgren–Chriss optimal execution) plus an interactive Capstone Tearsheet dashboard powered by `web/public/data/capstone_results.json`.
2. **Quantitative Research Library (`quantlab/`)**: Pure-NumPy/SciPy numerical finance modules (`core/`, `data/`, `projects/`) and a **100% self-contained Flagship CV Capstone (`quantlab/capstone/`)** with automated 5-page PDF research monograph generation, publication-quality charts, and unit tests.

---

## Flagship Capstone Summary (`quantlab/capstone/`)

The flagship capstone implements an end-to-end **Cross-Sectional Statistical Arbitrage Research Pipeline** evaluated on a **calibrated synthetic multi-factor equity panel** (`dataSource = "calibrated_synthetic_panel"`, `isSynthetic = true`) designed to isolate methodological properties and eliminate retail backtest traps (lookahead bias, overlapping-label leakage, sample-covariance blowup, and transaction-cost blindness):

- **Calibrated Synthetic Universe (Default Benchmark)**: $N = 80$ synthetic equities across 5 sectors, $T = 1{,}260$ simulated business days (504-day warmup + **756 strictly out-of-sample simulated trading days**, placeholder calendar dates `2021-12-08` to `2024-10-30`), GARCH(1,1) volatility clustering, Student-$t$ fat tails, realistic low-SNR true daily $R^2 = 0.26\%$ (`0.002559`), plus an optional live daily US equity loader (`--stooq`) with automatic offline fallback.
- **Strictly Causal Features & Purged Walk-Forward CV**: 10 point-in-time cross-sectional features (rank-Gaussianized with average tie-breaking, winsorized $[-3, 3]$, $\mu=0, \sigma=1$ at each date $t$) validated across **36 monthly** Purged & Embargoed Walk-Forward CV folds ($h = 5$d horizon, $e = 5$d embargo).
- **Pure-NumPy Alpha Models**: Unregularized OLS, QR-SVD L2 Ridge (9-point $\alpha$-grid `[100..2,000,000]` tuned by inner Purged K-Fold **MSE**, `0/36` boundary hits), vectorized Depth-2 Quantile-Split GBDT (`n_estimators=45, lr=0.08, n_bins=12, l2_reg=80, min_leaf=100`, capturing the nonlinear liquidity-shock $\times$ reversal and volatility-regime momentum interactions parameterized in the synthetic DGP), and a strictly lagged EWMA Rank-IC Weighted Ensemble (Ridge + GBDT).
- **Random Matrix Theory & TC-Aware Convex Optimization**: Rolling 252-day Marchenko–Pastur Constant-Residual Eigenvalue Clipping + 21d EWMA vol scaling fed into a 2-block ADMM convex optimizer (`max_iter=120, tol=1e-6`, dollar-neutral $\sum w_i = 0$, $\|w\|_1 \le 2.0$, $|w_i| \le 5\%$, 8.0 bps one-way linear cost + quadratic market impact `quad_impact_coeff = 0.002`, optimizer penalty $\eta = 0.004 = 2 \times 0.002$).

### Verified Simulated Out-of-Sample Results (Calibrated Synthetic Panel, 756 OOS Days)

> **Data-Regime Notice:** All figures below are **simulated out-of-sample** results on the deterministic **calibrated synthetic equity panel** exported to `web/public/data/capstone_results.json` (`isSynthetic: true`, true daily $R^2 = 0.26\%$). Placeholder calendar dates (`2021-12-08` to `2024-10-30`) do not represent empirical US equity history. They measure methodology recovery, not live alpha.

| Metric / Benchmark | Verified Value | Notes (Synthetic Panel Benchmark) |
| :--- | :---: | :--- |
| **RMT + TC-Aware Optimal Net Sharpe** | **2.53** (`2.528`) | Gross Sharpe **2.76** (`2.764`), Cum Net **+78.54%** (Gross **+88.60%**), Max DD **-10.52%**, Daily 1-Way TO **4.27%** (**10.8×** ann) |
| **Deflated Sharpe Ratio (DSR, $M = 7$ real trials)** | **99.3%** | Frequentist $1 - p$ test vs. $\text{SR}_0 = 1.09$ (mean trial return corr **0.71**); best/max trial GBDT (SR **2.90**): **99.9%** |
| **Breakeven Linear Cost** | **98.3 bps** | **12.3×** buffer over assumed 8.0 bps linear + quadratic impact (`0.002`) schedule |
| **Ensemble 5-Day Mean Rank IC** | **0.0546** | **Daily (unannualized) ICIR 0.44** (`0.4405`), Newey–West HAC $t$ **6.07** ($L = 12$ Bartlett; HH `MA(4)` ref **5.82**) |
| **Marginal 1-Day IC Decay ($k = 1 \to 20$d)** | **0.0282 → 0.0198** | True single-day `IC(s_t, r_{t+k})` in `icDecay` (cumulative `[t+1..t+h]` stored separately in `icCumulative`) |
| **Ablation: Sample-Cov Markowitz (No TC, Net)** | **0.74** | Identical Ensemble alpha, no RMT cleaning, no TC penalty (Vol **7.99%**, Daily TO **40.30%**, Cum **+18.28%**) |
| **Ablation: RMT Markowitz (No TC, Net)** | **0.99** | **+0.25** Net Sharpe from pure RMT cleaning alone (Vol **7.96%**, Daily TO **39.43%**, Cum **+25.49%**); TC-aware ADMM adds **+1.54** |
| **Benchmark: Naive Decile Long-Short (Net)** | **1.42** | Top/bottom 10% equal-weight long-short (Vol **13.50%**, Daily TO **51.81%**, MDD **-19.74%**, Cum **+72.88%**) |
| **RMT Spectral Conditioning** | **184.1 → 84.9** | $2.17\times$ median condition number drop ($q = 0.3175$, $\lambda_+ = 1.584$) |
| **Zero-Alpha GMV OOS Vol (2×2 Decomp.)** | **13.28% → 12.16%** | Unconstrained GMV: `raw+252d` **13.28%**, `rmt+252d` **11.69%**, `raw+21d` **13.42%**, `rmt+21d` **12.16%** (vs. constrained alpha Markowitz vol **7.99% / 7.96% / 7.77%**) |
| **White-Noise Leakage Proof ($R^2 = 0$, $n = 10$)** | **+10.38 ± 0.92 vs. +0.04 ± 1.25** | Per-asset RBF KRR with inside-fold standardization; Rank IC **+0.408** (Naive K-Fold) vs. **+0.008** (Purged WF) |

#### Model Comparison (Synthetic Panel, RMT + TC-Aware ADMM, NW $L = 12$)

| Model | 5d Mean Rank IC | Daily ICIR | NW HAC $t$ ($L=12$) | Gross SR | Net SR | Ann. TO | Max DD |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **OLS Baseline** | 0.0497 | 0.4068 | 5.46 | 1.85 | 1.62 | 10.8× | -10.73% |
| **SVD Ridge (L2)** | 0.0520 | 0.4283 | 5.74 | 2.14 | 1.92 | 10.2× | -9.92% |
| **Shallow GBDT (Depth-2)** | 0.0533 (`0.05325`) | 0.4320 | 6.03 | 3.22 | 2.90 | 13.7× | -5.89% |
| **IC-Weighted Ensemble** | **0.0546** | **0.4405** | **6.07** | 2.76 | **2.53** | 10.8× | -10.52% |

*(Ridge inner-CV MSE selected $\alpha$ across 36 folds: `20,000`: 13, `50,000`: 13, `150,000`: 7, `500,000`: 3 — `0/36` boundary hits. Top 6 GBDT split-gain importances: `mom_63_5_vol` 24.84%, `vol_21d` 19.31%, `vol_asym_21d` 17.20%, `mom_21_5_vol` 10.83%, `amihud_21d` 9.85%, `vol_shock_5_63` 5.56%.)*

---

## Quickstart

### 1. Python Quantitative Lab (`quantlab/`)

> **Prerequisites:** Requires Python 3.11+ with `numpy`, `scipy`, `pandas`, `matplotlib`, `seaborn`, and `reportlab`. On Windows you may invoke `py -3 -m ...`; on macOS/Linux use `python3 -m ...`.

```bash
# Run the complete Flagship Capstone pipeline (generates PDF, PNGs & web JSON)
python -m quantlab.capstone.run_capstone

# Optional: attempt live Stooq US equity download with offline fallback
python -m quantlab.capstone.run_capstone --stooq

# Run Capstone verification & anti-leakage unit test suite (16 tests)
python -m unittest quantlab/tests/test_capstone.py -v

# Run core projects test suite (15 tests)
python -m unittest quantlab/tests/test_projects.py -v

# Run URL/CSV security & sanitizer test suite (16 tests)
python -m unittest quantlab/tests/test_security.py -v
```

### 2. Interactive Web App (`web/`)

```bash
cd web
npm install
npm run dev      # Start local Vite dev server
npm run build    # Type-check and build production bundle
```

---

## Repository Directory Map

```text
quantpath/
├── README.md                              # Project overview & quickstart
├── CV_GUIDE.md                            # Physics-to-QR CV bullets & 12 deep interview Q&As
├── quantlab/
│   ├── capstone/                          # 100% self-contained Flagship CV Capstone
│   │   ├── universe.py                    # Calibrated synthetic 80-stock panel + --stooq loader
│   │   ├── features.py                    # 10 strictly causal rank-Gaussianized cross-sectional features
│   │   ├── purged_cv.py                   # PurgedWalkForwardCV, PurgedKFold & White-Noise Leakage Proof
│   │   ├── alpha_models.py                # OLS, SVD Ridge (MSE inner CV), Depth-2 GBDT, Lagged IC Ensemble
│   │   ├── risk_optimizer.py              # Marchenko-Pastur RMT denoising & 2-block ADMM TC optimizer
│   │   ├── backtest_stats.py              # Spearman IC, NW/HH HAC t-stat, IC decay, TC simulator & DSR
│   │   ├── report_pdf.py                  # Publication-grade Matplotlib charts & 5-page ReportLab PDF
│   │   └── run_capstone.py                # End-to-end CLI runner & JSON tearsheet exporter
│   ├── core/                              # Reusable stochastic, hedging, Kalman, RMT & execution modules
│   ├── data/                              # Market data fetchers & synthetic generators
│   ├── projects/                          # Guided quant projects (P1 Delta Hedging, P2 OU/Kalman, P3 RMT+AC)
│   ├── output/                            # Generated flagship PDF monograph & high-DPI PNG figures
│   │   ├── capstone_research_report.pdf
│   │   ├── capstone_tearsheet.png
│   │   ├── capstone_ic_analysis.png
│   │   └── capstone_rmt_spectrum.png
│   └── tests/
│       ├── test_capstone.py               # 16 anti-leakage, RMT, DSR, constraint & schema verification tests
│       ├── test_projects.py               # 15 core & mini-project verification tests
│       └── test_security.py               # 16 SSRF, URL allowlist & CSV sanitization security tests
└── web/
    ├── public/data/capstone_results.json  # Verified synthetic capstone JSON tearsheet consumed by the web UI
    └── src/                               # React 19 + TypeScript + Vite interactive QuantPath app
```

---

## Career & Interview Prep

See [`CV_GUIDE.md`](CV_GUIDE.md) for copy-ready LaTeX & Markdown CV bullets (explicitly framed as a calibrated synthetic benchmark), a Physics-to-Quant translation matrix, instructions for extending the capstone with custom real-data alpha hypotheses, and 12 deep Quantitative Researcher interview defense Q&As.
