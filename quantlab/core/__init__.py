"""Core quantitative finance algorithms built from physics foundations."""

from quantlab.core.cointegration_kalman import (
    adf_test,
    backtest_pair_strategy,
    fit_ou_ar1,
    fit_ou_mle,
    kalman_hedge_ratio,
    ols_static_hedge_ratio,
)
from quantlab.core.execution_almgren_chriss import (
    AlmgrenChrissParams,
    compute_kappa,
    discrete_trade_schedule,
    efficient_execution_frontier,
    implementation_shortfall_moments,
    optimal_trading_rate,
    optimal_trajectory,
    simulate_execution_is,
)
from quantlab.core.hedging import (
    bs_greeks,
    bs_price,
    hedging_convergence_study,
    heston_call_price_fourier,
    heston_cf,
    heston_implied_vol_smile,
    heston_option_price_mc,
    implied_volatility,
    leland_adjusted_volatility,
    simulate_delta_hedging,
)
from quantlab.core.rmt_covariance import (
    evaluate_oos_portfolio,
    ledoit_wolf_shrinkage,
    marchenko_pastur_bounds,
    marchenko_pastur_pdf,
    markowitz_turnover_weights,
    minimum_variance_weights,
    rmt_clean_covariance,
    rmt_clip_correlation,
    sample_correlation_and_vol,
)
from quantlab.core.stochastic import (
    autocorrelation,
    epps_effect,
    excess_kurtosis,
    fit_student_t_tail,
    leverage_effect,
    log_returns,
    stylized_facts_report,
    volatility_clustering_stats,
)

__all__ = [
    # stochastic
    "log_returns",
    "excess_kurtosis",
    "fit_student_t_tail",
    "autocorrelation",
    "volatility_clustering_stats",
    "leverage_effect",
    "epps_effect",
    "stylized_facts_report",
    # hedging
    "bs_price",
    "bs_greeks",
    "implied_volatility",
    "heston_cf",
    "heston_call_price_fourier",
    "heston_option_price_mc",
    "heston_implied_vol_smile",
    "leland_adjusted_volatility",
    "simulate_delta_hedging",
    "hedging_convergence_study",
    # cointegration_kalman
    "fit_ou_ar1",
    "fit_ou_mle",
    "adf_test",
    "ols_static_hedge_ratio",
    "kalman_hedge_ratio",
    "backtest_pair_strategy",
    # rmt_covariance
    "marchenko_pastur_bounds",
    "marchenko_pastur_pdf",
    "sample_correlation_and_vol",
    "rmt_clip_correlation",
    "rmt_clean_covariance",
    "ledoit_wolf_shrinkage",
    "minimum_variance_weights",
    "markowitz_turnover_weights",
    "evaluate_oos_portfolio",
    # execution_almgren_chriss
    "AlmgrenChrissParams",
    "compute_kappa",
    "optimal_trajectory",
    "optimal_trading_rate",
    "discrete_trade_schedule",
    "implementation_shortfall_moments",
    "efficient_execution_frontier",
    "simulate_execution_is",
]
