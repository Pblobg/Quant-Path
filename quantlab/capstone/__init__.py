"""Flagship Quantitative Research Capstone Package.

Self-contained institutional cross-sectional statistical arbitrage research pipeline:
- Calibrated multi-factor equity panel with GARCH(1,1) vol clustering & Student-t tails
- Strictly causal point-in-time cross-sectional features
- Purged & Embargoed Walk-Forward CV + White-Noise Leakage Demonstration
- Pure-NumPy Alpha Models (OLS, SVD Ridge, Shallow Depth-2 GBDT, IC-Weighted Ensemble)
- Marchenko-Pastur RMT Covariance Denoising & TC-Aware Convex Portfolio Optimizer
- Institutional Backtest Diagnostics (Rank IC, ICIR, HAC t-stat, DSR, Breakeven TC)
- Publication-quality plots, multi-page ReportLab PDF report, and JSON tearsheet export
"""

from .universe import EquityPanel, generate_universe, load_stooq_universe
from .features import build_features, build_forward_returns, cross_sectional_rank_norm
from .purged_cv import PurgedKFold, PurgedWalkForwardCV, run_leakage_experiment
from .alpha_models import (
    OLSAlphaModel,
    RidgeAlphaModel,
    ShallowGBDTAlphaModel,
    ICWeightedEnsemble,
)
from .risk_optimizer import (
    RMTDiagnostics,
    rmt_denoise_covariance,
    project_portfolio_constraints,
    solve_tc_aware_portfolio,
    naive_decile_weights,
    sample_markowitz_weights,
)
from .backtest_stats import (
    compute_daily_rank_ic,
    compute_ic_stats,
    compute_ic_decay,
    simulate_portfolio_returns,
    compute_deflated_sharpe_ratio,
    compute_deflated_sharpe_diagnostics,
    default_newey_west_lag,
    hansen_hodrick_tstat,
    newey_west_tstat,
)

__all__ = [
    "EquityPanel",
    "generate_universe",
    "load_stooq_universe",
    "build_features",
    "build_forward_returns",
    "cross_sectional_rank_norm",
    "PurgedKFold",
    "PurgedWalkForwardCV",
    "run_leakage_experiment",
    "OLSAlphaModel",
    "RidgeAlphaModel",
    "ShallowGBDTAlphaModel",
    "ICWeightedEnsemble",
    "RMTDiagnostics",
    "rmt_denoise_covariance",
    "project_portfolio_constraints",
    "solve_tc_aware_portfolio",
    "naive_decile_weights",
    "sample_markowitz_weights",
    "compute_daily_rank_ic",
    "compute_ic_stats",
    "compute_ic_decay",
    "simulate_portfolio_returns",
    "compute_deflated_sharpe_ratio",
    "compute_deflated_sharpe_diagnostics",
    "default_newey_west_lag",
    "hansen_hodrick_tstat",
    "newey_west_tstat",
]
