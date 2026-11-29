<img src="assets/icon.svg" width="64" height="64" alt="QuantPath Logo">

# QuantPath

**Interactive Quantitative Finance Learning Platform & Institutional Research Lab** — built for Physics, Mathematics, and Engineering students preparing for Quantitative Researcher (QR) and Quantitative Trader (QT) roles.

QuantPath combines:
1. **Interactive Web Lab (`web/`)**: A React + TypeScript + KaTeX curriculum with interactive real-time simulators (stochastic processes, delta hedging, Ornstein–Uhlenbeck / Kalman stat-arb, RMT covariance, and an interactive Capstone Tearsheet dashboard powered by `web/public/data/capstone_results.json`).
2. **Quantitative Research Library (`quantlab/`)**: Pure-NumPy/SciPy numerical finance modules (`core/`, `data/`, `projects/`) and a **100% self-contained Flagship CV Capstone (`quantlab/capstone/`)** with automated PDF research monograph generation, publication-quality charts, and unit tests.

---

## Flagship Capstone Summary (`quantlab/capstone/`)

The flagship capstone implements an end-to-end **Cross-Sectional Statistical Arbitrage Research Pipeline** designed to eliminate retail backtest traps (lookahead bias, overlapping-label leakage, sample-covariance blowup, and transaction-cost blindness):

- **Universe**: $N = 80$ equities across 5 sectors, $T = 1{,}260$ business days (504-day warmup + **756 strictly out-of-sample trading days**), GARCH(1,1) volatility clustering, Student-$t$ fat tails, realistic low-SNR daily $R^2 = 0.26\%$, plus optional live daily US equity loader (`--stooq`) with automatic offline fallback.
- **Strictly Causal Features & Purged Walk-Forward CV**: 10 point-in-time cross-sectional features (rank-Gaussianized, winsorized $[-3, 3]$, $\mu=0, \sigma=1$ at each date $t$) validated under monthly Purged & Embargoed Walk-Forward CV ($h = 5$d horizon, $e = 5$d embargo).
- **Pure-NumPy Alpha Models**: Unregularized OLS, QR-SVD L2 Ridge (inner Purged K-Fold $\lambda$-tuning), vectorized Depth-2 Quantile-Split GBDT (capturing non-linear liquidity-shock $\times$ reversal and volatility-regime momentum interactions), and a strictly lagged EWMA Rank-IC Weighted Ensemble.
- **Random Matrix Theory & TC-Aware Convex Optimization**: Rolling 252-day Marchenko–Pastur Constant-Residual Eigenvalue Clipping + 21d EWMA vol scaling fed into a 2-block ADMM convex optimizer ($\sum w = 0$, $\|w\|_1 \le 2.0$, $|w_i| \le 5\%$, 8 bps one-way linear cost + quadratic market impact).

### Verified Out-of-Sample Results (756 OOS Trading Days)

| Metric / Benchmark | Verified Value | Notes |
| :--- | :---: | :--- |
| **RMT + TC-Aware Optimal Net Sharpe** | **2.04** | Gross Sharpe **2.29**, Max DD **-12.66%**, Daily 1-Way TO **4.58%** |
| **Deflated Sharpe Ratio Probability (DSR)** | **94.9%** | Bailey–López de Prado (2014) multiple-testing & non-normality control |
| **Breakeven Linear Cost** | **76.4 bps** | 9.5× buffer over assumed 8.0 bps linear + quadratic impact schedule |
| **Ensemble 5-Day Mean Rank IC** | **0.0547** | Daily ICIR **0.44**, Newey–West HAC $t$-stat **6.90** (vs. OLS 0.0497) |
| **Benchmark: Raw Sample-Cov Markowitz (Net)** | **0.53** | Identical alpha, no RMT cleaning, no TC penalty |
| **Benchmark: Naive Decile Long-Short (Net)** | **0.81** | Top/bottom 10% equal-weight long-short |
| **RMT Spectral Conditioning** | **184.1 → 84.9** | $2.17\times$ condition number drop; GMV OOS vol **13.28% → 12.16%** |
| **White-Noise Leakage Proof ($R^2 = 0$)** | **+10.08 vs. -0.63** | Naive Random 5-Fold CV vs. Purged Walk-Forward CV Sharpe |

---

## Quickstart

### 1. Python Quantitative Lab (`quantlab/`)

> **Prerequisites:** Requires Python 3.11+ with `numpy`, `scipy`, `pandas`, `matplotlib`, `seaborn`, and `reportlab`. On Windows you may invoke `py -3 -m ...`; on macOS/Linux use `python3 -m ...`.

```bash
# Run the complete Flagship Capstone pipeline (generates PDF, PNGs & web JSON)
python -m quantlab.capstone.run_capstone

# Optional: attempt live Stooq US equity download with offline fallback
python -m quantlab.capstone.run_capstone --stooq

# Run Capstone verification & anti-leakage unit test suite
python -m unittest quantlab/tests/test_capstone.py -v

# Run core projects test suite
python -m unittest quantlab/tests/test_projects.py -v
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
│   │   ├── universe.py                    # Calibrated 80-stock multi-factor panel + --stooq loader
│   │   ├── features.py                    # 10 strictly causal rank-Gaussianized cross-sectional features
│   │   ├── purged_cv.py                   # PurgedWalkForwardCV, PurgedKFold & White-Noise Leakage Proof
│   │   ├── alpha_models.py                # OLS, SVD Ridge, Pure-NumPy Depth-2 GBDT, Lagged IC Ensemble
│   │   ├── risk_optimizer.py              # Marchenko-Pastur RMT denoising & 2-block ADMM TC optimizer
│   │   ├── backtest_stats.py              # Spearman IC, HAC t-stat, IC decay, TC simulator & DSR
│   │   ├── report_pdf.py                  # Publication-grade Matplotlib charts & 5-page ReportLab PDF
│   │   └── run_capstone.py                # End-to-end CLI runner & JSON tearsheet exporter
│   ├── core/                              # Reusable stochastic, hedging, Kalman, RMT & execution modules
│   ├── data/                              # Market data fetchers & synthetic generators
│   ├── projects/                          # Guided quant projects (P1 Delta Hedging, P2 OU/Kalman, P3 RMT)
│   ├── output/                            # Generated flagship PDF monograph & high-DPI PNG figures
│   │   ├── capstone_research_report.pdf
│   │   ├── capstone_tearsheet.png
│   │   ├── capstone_ic_analysis.png
│   │   └── capstone_rmt_spectrum.png
│   └── tests/
│       ├── test_capstone.py               # 9 anti-leakage, RMT, constraint & schema verification tests
│       └── test_projects.py               # Core project tests
└── web/
    ├── public/data/capstone_results.json  # Verified capstone JSON tearsheet consumed by the web UI
    └── src/                               # React 19 + TypeScript + Vite interactive QuantPath app
```

---

## Career & Interview Prep

See [`CV_GUIDE.md`](CV_GUIDE.md) for copy-ready LaTeX & Markdown CV bullets, a Physics-to-Quant translation matrix, instructions for extending the capstone with custom real-data alpha hypotheses, and 12 deep Quantitative Researcher interview defense Q&As.
