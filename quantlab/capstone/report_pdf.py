"""Publication-Quality Visuals & Multi-Page Academic PDF Research Report.

Generates:
- quantlab/output/capstone_tearsheet.png
- quantlab/output/capstone_ic_analysis.png
- quantlab/output/capstone_rmt_spectrum.png
- quantlab/output/capstone_research_report.pdf (via ReportLab + Unicode TTF fonts)
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.font_manager as fm
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    HRFlowable,
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


# Institutional quantitative research color palette
NAVY = "#1B365D"
TEAL = "#0E7C7B"
AMBER = "#D97706"
CRIMSON = "#B91C1C"
PURPLE = "#6D28D9"
SLATE = "#475569"
LIGHT_BG = "#F8FAFC"
GRID_COLOR = "#CBD5E1"

_FONT_CACHE: Optional[Tuple[str, str, str, str]] = None


def _register_unicode_fonts() -> Tuple[str, str, str, str]:
    """Register bundled Matplotlib DejaVuSans TTF family for full Unicode math support.

    Returns (regular, bold, italic, bold_italic) font names, falling back cleanly
    to standard Type-1 Helvetica if DejaVuSans TTF files cannot be located.
    """
    global _FONT_CACHE
    if _FONT_CACHE is not None:
        return _FONT_CACHE

    ttf_dir = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
    variants = {
        "DejaVuSans": ("DejaVuSans.ttf", "normal", "normal"),
        "DejaVuSans-Bold": ("DejaVuSans-Bold.ttf", "bold", "normal"),
        "DejaVuSans-Oblique": ("DejaVuSans-Oblique.ttf", "normal", "italic"),
        "DejaVuSans-BoldOblique": ("DejaVuSans-BoldOblique.ttf", "bold", "italic"),
    }

    resolved: Dict[str, Path] = {}
    for font_name, (filename, weight, style) in variants.items():
        candidate = ttf_dir / filename
        if not candidate.exists():
            try:
                found = Path(
                    fm.findfont(
                        fm.FontProperties(family="DejaVu Sans", weight=weight, style=style),
                        fallback_to_default=False,
                    )
                )
                if found.exists() and found.suffix.lower() == ".ttf":
                    candidate = found
            except ValueError:
                pass
        if candidate.exists():
            resolved[font_name] = candidate

    if len(resolved) == 4:
        try:
            for font_name, path in resolved.items():
                if font_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(font_name, str(path)))
            registerFontFamily(
                "DejaVuSans",
                normal="DejaVuSans",
                bold="DejaVuSans-Bold",
                italic="DejaVuSans-Oblique",
                boldItalic="DejaVuSans-BoldOblique",
            )
            _FONT_CACHE = (
                "DejaVuSans",
                "DejaVuSans-Bold",
                "DejaVuSans-Oblique",
                "DejaVuSans-BoldOblique",
            )
            return _FONT_CACHE
        except Exception:
            pass

    _FONT_CACHE = ("Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique")
    return _FONT_CACHE


def _apply_pub_style() -> None:
    plt.rcParams.update(
        {
            "figure.facecolor": "white",
            "axes.facecolor": "white",
            "axes.edgecolor": "#94A3B8",
            "axes.linewidth": 0.8,
            "axes.grid": True,
            "grid.color": "#E2E8F0",
            "grid.linestyle": "--",
            "grid.linewidth": 0.6,
            "font.family": "DejaVu Sans",
            "font.size": 9.5,
            "axes.titlesize": 11,
            "axes.titleweight": "bold",
            "axes.labelsize": 9.5,
            "legend.frameon": True,
            "legend.facecolor": "white",
            "legend.edgecolor": "#CBD5E1",
            "legend.fontsize": 8.2,
            "xtick.labelsize": 8.5,
            "ytick.labelsize": 8.5,
        }
    )


def generate_tearsheet_plot(
    dates: pd.DatetimeIndex,
    strat_series: Dict[str, np.ndarray],
    rmt_net_daily: np.ndarray,
    sample_net_daily: np.ndarray,
    decile_net_daily: np.ndarray,
    turnover_series: Dict[str, np.ndarray],
    out_path: Path,
    cost_bps: float = 8.0,
) -> None:
    """Save 3-panel OOS strategy tearsheet (Cumulative Return, Drawdown, Rolling Sharpe & Turnover)."""
    _apply_pub_style()
    fig, axes = plt.subplots(3, 1, figsize=(10.5, 8.6), gridspec_kw={"height_ratios": [1.55, 1.0, 1.0]})

    # Panel 1: Cumulative Returns
    ax = axes[0]
    ax.plot(
        dates,
        strat_series["rmtTcOptimalGrossCumRet"] * 100.0,
        color=TEAL,
        lw=1.4,
        ls="--",
        alpha=0.85,
        label="RMT + TC-Aware Optimal (Gross)",
    )
    ax.plot(
        dates,
        strat_series["rmtTcOptimalNetCumRet"] * 100.0,
        color=NAVY,
        lw=2.2,
        label=f"RMT + TC-Aware Optimal (Net, {cost_bps:g} bps + Impact)",
    )
    if "rmtNoTcMarkowitzNetCumRet" in strat_series:
        ax.plot(
            dates,
            strat_series["rmtNoTcMarkowitzNetCumRet"] * 100.0,
            color=PURPLE,
            lw=1.4,
            ls="-.",
            alpha=0.85,
            label="RMT Markowitz, No TC Penalty (Net)",
        )
    ax.plot(
        dates,
        strat_series["sampleMarkowitzNetCumRet"] * 100.0,
        color=AMBER,
        lw=1.5,
        label="Raw Sample-Cov Markowitz, No TC (Net)",
    )
    ax.plot(
        dates,
        strat_series["naiveDecileNetCumRet"] * 100.0,
        color=CRIMSON,
        lw=1.3,
        alpha=0.85,
        label="Naive Decile Long-Short (Net)",
    )
    ax.axhline(0.0, color="#64748B", lw=0.8, ls=":")
    ax.set_title("Out-of-Sample Cumulative Performance: RMT + TC-Aware Optimizer vs. Benchmarks")
    ax.set_ylabel("Cumulative Return (%)")
    ax.legend(loc="upper left", ncol=2, fontsize=7.9)
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))

    # Panel 2: Underwater Drawdowns (anchored at initial NAV = 1.0)
    def _dd(r: np.ndarray) -> np.ndarray:
        eq = np.concatenate(([1.0], np.cumprod(1.0 + r)))
        pk = np.maximum.accumulate(np.maximum(eq, 1e-12))
        return (eq[1:] / pk[1:] - 1.0) * 100.0

    ax2 = axes[1]
    dd_rmt = _dd(rmt_net_daily)
    dd_smp = _dd(sample_net_daily)
    dd_dec = _dd(decile_net_daily)
    ax2.fill_between(dates, dd_rmt, 0.0, color=NAVY, alpha=0.18)
    ax2.plot(dates, dd_rmt, color=NAVY, lw=1.8, label=f"RMT + TC-Aware (Max DD: {np.min(dd_rmt):.1f}%)")
    ax2.plot(dates, dd_smp, color=AMBER, lw=1.4, label=f"Sample Markowitz (Max DD: {np.min(dd_smp):.1f}%)")
    ax2.plot(dates, dd_dec, color=CRIMSON, lw=1.2, alpha=0.8, label=f"Naive Decile (Max DD: {np.min(dd_dec):.1f}%)")
    ax2.set_title("Underwater Equity Drawdown Profile (Net of Transaction Costs)")
    ax2.set_ylabel("Drawdown (%)")
    ax2.legend(loc="lower left", ncol=3, fontsize=8.0)
    ax2.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))

    # Panel 3: Rolling 63-day Sharpe + Turnover comparison (twin axis)
    ax3 = axes[2]
    win = 63
    roll_sr = np.full(len(rmt_net_daily), np.nan)
    for t in range(win - 1, len(rmt_net_daily)):
        seg = rmt_net_daily[t - win + 1 : t + 1]
        sd = float(np.std(seg, ddof=1))
        if sd > 1e-12:
            roll_sr[t] = np.sqrt(252.0) * float(np.mean(seg)) / sd
    ax3.plot(dates, roll_sr, color=TEAL, lw=1.8, label="RMT + TC-Aware Rolling 63d Net Sharpe")
    ax3.axhline(0.0, color="#64748B", lw=0.8, ls=":")
    ax3.set_ylabel("Rolling 63d Sharpe", color=TEAL)
    ax3.tick_params(axis="y", labelcolor=TEAL)

    ax3b = ax3.twinx()
    to_rmt_roll = pd.Series(turnover_series["rmt"] * 100.0).rolling(21, min_periods=5).mean().to_numpy()
    to_smp_roll = pd.Series(turnover_series["sample"] * 100.0).rolling(21, min_periods=5).mean().to_numpy()
    ax3b.plot(dates, to_rmt_roll, color=NAVY, lw=1.2, ls="--", alpha=0.75, label="21d Avg One-Way Turnover: RMT+TC (%)")
    ax3b.plot(dates, to_smp_roll, color=AMBER, lw=1.2, ls=":", alpha=0.8, label="21d Avg One-Way Turnover: Sample Markowitz (%)")
    ax3b.set_ylabel("Daily One-Way Turnover (%)", color=SLATE)
    ax3b.grid(False)
    ax3.set_title("Rolling 63-Day Net Sharpe & Realized Portfolio Turnover Discipline")
    ax3.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))

    lines1, labels1 = ax3.get_legend_handles_labels()
    lines2, labels2 = ax3b.get_legend_handles_labels()
    ax3.legend(lines1 + lines2, labels1 + labels2, loc="upper right", fontsize=7.6)

    fig.tight_layout(pad=1.5)
    fig.savefig(out_path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def generate_ic_analysis_plot(
    dates: pd.DatetimeIndex,
    daily_ics_map: Dict[str, np.ndarray],
    ic_decay: List[Dict[str, float]],
    leakage_exp: Dict[str, Any],
    out_path: Path,
    ic_cumulative: Optional[List[Dict[str, float]]] = None,
) -> None:
    """Save 3-panel IC Analysis (Cum IC, Marginal vs Cum Decay, White-Noise Leakage Proof)."""
    _apply_pub_style()
    fig, axes = plt.subplots(1, 3, figsize=(13.6, 4.4))

    # Left: Cumulative Daily Spearman Rank IC across models
    ax1 = axes[0]
    palette = {
        "OLS Baseline": SLATE,
        "SVD Ridge (L2)": AMBER,
        "Shallow GBDT (Depth-2)": TEAL,
        "IC-Weighted Ensemble": NAVY,
    }
    for name, ics in daily_ics_map.items():
        clean = np.nan_to_num(ics, nan=0.0)
        cum_ic = np.cumsum(clean)
        lw = 2.3 if "Ensemble" in name else 1.5
        ax1.plot(dates, cum_ic, label=f"{name} ({np.nanmean(ics):.3f})", color=palette.get(name, NAVY), lw=lw)
    ax1.set_title("Cumulative OOS Spearman Rank IC (5d)")
    ax1.set_ylabel("Cumulative Rank IC")
    ax1.legend(loc="upper left", fontsize=7.5)
    ax1.xaxis.set_major_locator(mdates.YearLocator())
    ax1.xaxis.set_major_formatter(mdates.DateFormatter("%Y"))

    # Middle: Marginal Single-Day IC Horizon Decay (true decay) + optional cumulative overlay
    ax2 = axes[1]
    horizons = [row["horizon"] for row in ic_decay]
    l_r, = ax2.plot(horizons, [row["ridgeIC"] for row in ic_decay], marker="o", color=AMBER, lw=1.7, label="Ridge 1d IC(t+k)")
    l_g, = ax2.plot(horizons, [row["gbdtIC"] for row in ic_decay], marker="s", color=TEAL, lw=1.7, label="GBDT 1d IC(t+k)")
    l_e, = ax2.plot(horizons, [row["ensembleIC"] for row in ic_decay], marker="D", color=NAVY, lw=2.2, label="Ens 1d IC(t+k)")
    ax2.set_xticks(horizons)
    ax2.set_ylim(0.0, max(max(row["ensembleIC"] for row in ic_decay), max(row["gbdtIC"] for row in ic_decay), 0.02) * 1.38)
    ax2.set_title("Alpha IC Horizon Decay (Marginal 1d)")
    ax2.set_xlabel("Forward Lag k (Trading Days)")
    ax2.set_ylabel("Marginal 1-Day Rank IC", color=NAVY)
    handles = [l_r, l_g, l_e]
    labels = [h.get_label() for h in handles]

    if ic_cumulative:
        ax2b = ax2.twinx()
        l_c, = ax2b.plot(
            [row["horizon"] for row in ic_cumulative],
            [row["ensembleIC"] for row in ic_cumulative],
            marker="^",
            markersize=4.5,
            color=SLATE,
            lw=1.3,
            ls="--",
            alpha=0.8,
            label="Ens Cum. IC [t+1..t+h]",
        )
        ax2b.set_ylabel("Cumulative Forward IC", color=SLATE, fontsize=8.5)
        ax2b.tick_params(axis="y", labelcolor=SLATE, labelsize=8.0)
        ax2b.grid(False)
        ax2b.set_ylim(0.0, max(row["ensembleIC"] for row in ic_cumulative) * 1.25)
        handles.append(l_c)
        labels.append(l_c.get_label())

    ax2.legend(handles, labels, loc="lower left", fontsize=6.9, ncol=1)

    # Right: White-Noise Leakage Experiment (with +/- 1 SD error bars across trials)
    ax3 = axes[2]
    x_labels = ["Naive Random\nK-Fold (Leaked)", "Purged & Embargoed\nWalk-Forward CV"]
    sharpes = [
        float(leakage_exp["naiveKFoldNoiseSharpe"]),
        float(leakage_exp["purgedWalkForwardNoiseSharpe"]),
    ]
    sds = [
        float(leakage_exp.get("naiveKFoldNoiseSharpeStd", 0.0)),
        float(leakage_exp.get("purgedWalkForwardNoiseSharpeStd", 0.0)),
    ]
    ics_leak = [
        float(leakage_exp["naiveKFoldNoiseIC"]),
        float(leakage_exp["purgedWalkForwardNoiseIC"]),
    ]
    n_trials = int(leakage_exp.get("nTrials", 10))
    yerr = sds if any(s > 0 for s in sds) else None
    bars = ax3.bar(
        x_labels,
        sharpes,
        yerr=yerr,
        capsize=4,
        color=[CRIMSON, TEAL],
        width=0.50,
        edgecolor="#1E293B",
        linewidth=0.8,
        error_kw={"ecolor": "#334155", "lw": 1.1},
    )
    ax3.axhline(0.0, color="#334155", lw=0.9)
    ax3.axhline(1.5, color=CRIMSON, lw=0.9, ls="--", alpha=0.6, label="Spurious SR = 1.5")
    for bar, sr_v, sd_v, ic_v in zip(bars, sharpes, sds, ics_leak):
        top_ref = max(sr_v, 0.0) + sd_v
        y_pos = top_ref + 0.35
        txt = f"SR = {sr_v:+.2f} ± {sd_v:.2f}\nIC = {ic_v:+.3f}" if sd_v > 0 else f"SR = {sr_v:+.2f}\nIC = {ic_v:+.3f}"
        ax3.text(
            bar.get_x() + bar.get_width() / 2.0,
            y_pos,
            txt,
            ha="center",
            va="bottom",
            fontsize=7.6,
            fontweight="bold",
            color="#0F172A",
        )
    ymax = max(max(sr + sd for sr, sd in zip(sharpes, sds)) * 1.24, 3.0)
    ymin = min(min(sr - sd for sr, sd in zip(sharpes, sds)) - 0.8, -1.6)
    ax3.set_ylim(ymin, ymax)
    ax3.set_title(f"White-Noise Leakage (R²=0, n={n_trials})")
    ax3.set_ylabel("Annualized Sharpe (Per-Asset RBF KRR)")
    ax3.legend(loc="upper right", fontsize=7.4)

    fig.tight_layout(pad=1.4)
    fig.savefig(out_path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def generate_rmt_spectrum_plot(
    raw_eigs: np.ndarray,
    rmt_eigs: np.ndarray,
    q_ratio: float,
    sigma_bulk_sq: float,
    lambda_plus: float,
    lambda_minus: float,
    dates: pd.DatetimeIndex,
    raw_cond_series: np.ndarray,
    rmt_cond_series: np.ndarray,
    oos_vol_sample: float,
    oos_vol_rmt: float,
    out_path: Path,
) -> None:
    """Save 2-panel Marchenko-Pastur Eigenvalue Spectrum & Condition Number figure."""
    _apply_pub_style()
    fig, axes = plt.subplots(1, 2, figsize=(12.2, 4.4))

    # Left: Bulk Eigenvalue Histogram + Theoretical Marchenko-Pastur PDF
    ax1 = axes[0]
    bulk_cap = max(lambda_plus * 3.0, 5.5)
    bulk_raw = raw_eigs[raw_eigs <= bulk_cap]
    ax1.hist(
        bulk_raw,
        bins=26,
        density=True,
        color="#94A3B8",
        alpha=0.65,
        edgecolor="#334155",
        linewidth=0.6,
        label="Empirical Correlation Eigenvalues (Truncated)",
    )

    # Theoretical Marchenko-Pastur PDF over [lambda_minus, lambda_plus]
    lam_grid = np.linspace(max(lambda_minus, 1e-4), lambda_plus, 400)
    mp_pdf = (
        np.sqrt(np.maximum((lambda_plus - lam_grid) * (lam_grid - lambda_minus), 0.0))
        / (2.0 * np.pi * q_ratio * sigma_bulk_sq * lam_grid)
    )
    # Match mass fraction inside the truncated histogram support (bulk_raw)
    bulk_frac_trunc = float(np.sum(raw_eigs <= lambda_plus)) / float(max(len(bulk_raw), 1))
    ax1.plot(lam_grid, mp_pdf * bulk_frac_trunc, color=CRIMSON, lw=2.3, label=f"Marchenko-Pastur PDF (q = {q_ratio:.3f})")
    ax1.axvline(lambda_plus, color=NAVY, lw=1.8, ls="--", label=f"MP Bulk Edge λ+ = {lambda_plus:.2f}")

    clipped_val = float(np.min(rmt_eigs))
    ax1.axvline(clipped_val, color=TEAL, lw=1.8, ls=":", label=f"Clipped Bulk Mean = {clipped_val:.2f}")
    n_sig = int(np.sum(raw_eigs > lambda_plus))
    ax1.text(
        0.97,
        0.56,
        f"Retained Signal Modes: {n_sig}\n"
        f"Market Mode λ₁ = {raw_eigs[0]:.1f}\n"
        f"Clipped Noise Modes: {len(raw_eigs) - n_sig}",
        transform=ax1.transAxes,
        ha="right",
        va="center",
        fontsize=8.2,
        bbox={"boxstyle": "round,pad=0.4", "facecolor": LIGHT_BG, "edgecolor": "#94A3B8"},
    )
    ax1.set_title("Marchenko-Pastur Bulk Spectrum & Constant-Residual Clipping")
    ax1.set_xlabel("Correlation Matrix Eigenvalue λ")
    ax1.set_ylabel("Spectral Density")
    ax1.legend(loc="upper right", fontsize=7.6)

    # Right: Rolling Covariance Condition Number (log scale) + GMV OOS Vol inset
    ax2 = axes[1]
    ax2.semilogy(dates, raw_cond_series, color=AMBER, lw=1.6, alpha=0.9, label=f"Raw Sample Cov κ(Σ) (Med: {np.median(raw_cond_series):.0f})")
    ax2.semilogy(dates, rmt_cond_series, color=NAVY, lw=2.1, label=f"RMT Denoised Cov κ(Σ_RMT) (Med: {np.median(rmt_cond_series):.0f})")
    ax2.set_title("Covariance Condition Number κ(Σ) Over OOS Window")
    ax2.set_ylabel("Condition Number λ_max / λ_min (Log Scale)")
    ax2.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))
    ax2.legend(loc="upper right", fontsize=8.0)
    ax2.text(
        0.04,
        0.10,
        f"Zero-Alpha GMV OOS Vol (Raw+252d): {oos_vol_sample * 100:.2f}%\n"
        f"Zero-Alpha GMV OOS Vol (RMT+21d): {oos_vol_rmt * 100:.2f}%\n"
        f"Condition Number Reduction: {np.median(raw_cond_series) / max(np.median(rmt_cond_series), 1e-6):.1f}×",
        transform=ax2.transAxes,
        fontsize=8.0,
        bbox={"boxstyle": "round,pad=0.42", "facecolor": LIGHT_BG, "edgecolor": "#94A3B8"},
    )

    fig.tight_layout(pad=1.4)
    fig.savefig(out_path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def _make_header_footer(font_reg: str, is_synthetic: bool) -> Any:
    """Create running header/footer callback with generous non-overlapping spacing."""
    left_hdr = "QUANTPATH RESEARCH  |  STAT-ARB CAPSTONE"
    if is_synthetic:
        right_hdr = "Calibrated Synthetic Panel  •  Purged WF ML & RMT"
    else:
        right_hdr = "Live Stooq Panel  •  Purged WF ML & RMT"

    def _draw(canvas: Any, doc: Any) -> None:
        canvas.saveState()
        w, h = letter
        canvas.setStrokeColor(colors.HexColor("#CBD5E1"))
        canvas.setLineWidth(0.6)
        canvas.line(0.65 * inch, h - 0.50 * inch, w - 0.65 * inch, h - 0.50 * inch)
        canvas.line(0.65 * inch, 0.52 * inch, w - 0.65 * inch, 0.52 * inch)

        canvas.setFont(font_reg, 7.2)
        canvas.setFillColor(colors.HexColor("#475569"))
        canvas.drawString(0.65 * inch, h - 0.42 * inch, left_hdr)
        canvas.drawRightString(w - 0.65 * inch, h - 0.42 * inch, right_hdr)

        canvas.drawString(
            0.65 * inch,
            0.36 * inch,
            "Self-Contained Research Monograph — Pure NumPy/SciPy & ReportLab",
        )
        canvas.drawRightString(w - 0.65 * inch, 0.36 * inch, f"Page {doc.page}")
        canvas.restoreState()

    return _draw


def build_research_pdf(
    results: Dict[str, Any],
    feature_importances: List[Dict[str, float]],
    data_source: str,
    true_daily_r2: float,
    tearsheet_img: Path,
    ic_img: Path,
    rmt_img: Path,
    pdf_path: Path,
) -> None:
    """Compile a 5-page institutional academic-style PDF research report."""
    f_reg, f_bold, f_ital, _ = _register_unicode_fonts()

    meta = results["metadata"]
    hl = results["headlineMetrics"]
    leak = results["leakageExperiment"]
    rmt = results["rmtDiagnostics"]
    dsr_diag = results.get("dsrDiagnostics", {})
    ablation = results.get("portfolioAblation", [])
    mcfg = results.get("modelConfig", {})
    gbdt_cfg = mcfg.get("gbdt", {})
    opt_cfg = mcfg.get("optimizer", {})
    hac_cfg = mcfg.get("hacDiagnostics", {})
    gmv_decomp = rmt.get("gmvVolDecomposition", {})

    is_synthetic = bool(meta.get("isSynthetic", not str(data_source).startswith("stooq_")))
    cost_bps = float(meta["costBps"])
    quad_coeff = float(meta.get("quadImpactCoeff", 0.0020))
    horizon = int(meta["horizonDays"])
    embargo = int(meta.get("embargoDays", 5))
    warmup_days = int(meta.get("warmupDays", 504))
    n_folds = int(meta.get("nFolds", 36))
    hac_lag = int(meta.get("hacLag", hac_cfg.get("neweyWestLag", max(3 * (horizon - 1), 0))))
    hh_lag = int(hac_cfg.get("hansenHodrickOverlapLag", max(horizon - 1, 0)))
    hh_ens_t = hac_cfg.get("ensembleHansenHodrickTStat")

    cov_win = int(opt_cfg.get("covWindowDays", 252))
    ewma_hl = float(opt_cfg.get("ewmaVolHalflife", 21.0))
    max_gross = float(opt_cfg.get("maxGross", 2.0))
    max_pos = float(opt_cfg.get("maxPos", 0.05))
    gamma_risk = float(opt_cfg.get("gammaRisk", 22.0))
    eta_impact = float(opt_cfg.get("etaImpact", 2.0 * quad_coeff))
    admm_iter = int(opt_cfg.get("admmMaxIter", 120))
    fista_iter = int(opt_cfg.get("fistaMaxIter", 120))

    gbdt_n_est = int(gbdt_cfg.get("nEstimators", 45))
    gbdt_lr = float(gbdt_cfg.get("learningRate", 0.08))
    gbdt_l2 = float(gbdt_cfg.get("l2Reg", 80.0))
    gbdt_min_leaf = int(gbdt_cfg.get("minLeafSamples", 100))
    gbdt_sub = float(gbdt_cfg.get("subsample", 0.80))

    ridge_grid = mcfg.get("ridgeAlphaGrid", [])
    ridge_metric = str(mcfg.get("ridgeTuningMetric", "mse")).upper()
    ridge_counts = mcfg.get("ridgeSelectedAlphaCounts", {})

    doc = SimpleDocTemplate(
        str(pdf_path),
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.59 * inch,
        bottomMargin=0.58 * inch,
        title=meta["title"],
        author="QuantPath Research Lab",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "QPTitle",
        parent=styles["Title"],
        fontName=f_bold,
        fontSize=13.4,
        leading=16.5,
        textColor=colors.HexColor(NAVY),
        alignment=TA_LEFT,
        spaceAfter=3,
    )
    badge_style = ParagraphStyle(
        "QPBadge",
        parent=styles["Normal"],
        fontName=f_bold,
        fontSize=7.1,
        leading=9.0,
        textColor=colors.HexColor("#92400E" if is_synthetic else "#065F46"),
        alignment=TA_LEFT,
    )
    subtitle_style = ParagraphStyle(
        "QPSub",
        parent=styles["Normal"],
        fontName=f_ital,
        fontSize=8.2,
        leading=11.0,
        textColor=colors.HexColor(SLATE),
        spaceAfter=5,
    )
    h1_style = ParagraphStyle(
        "QPH1",
        parent=styles["Heading1"],
        fontName=f_bold,
        fontSize=10.3,
        leading=13.0,
        textColor=colors.HexColor(NAVY),
        spaceBefore=6,
        spaceAfter=2.5,
    )
    body_style = ParagraphStyle(
        "QPBody",
        parent=styles["Normal"],
        fontName=f_reg,
        fontSize=8.2,
        leading=11.3,
        textColor=colors.HexColor("#1E293B"),
        alignment=TA_JUSTIFY,
        spaceAfter=4,
    )
    caption_style = ParagraphStyle(
        "QPCaption",
        parent=styles["Normal"],
        fontName=f_ital,
        fontSize=7.3,
        leading=9.6,
        textColor=colors.HexColor(SLATE),
        alignment=TA_CENTER,
        spaceBefore=2.0,
        spaceAfter=4.5,
    )
    kpi_lbl = ParagraphStyle("KpiLbl", fontName=f_reg, fontSize=6.9, leading=8.6, textColor=colors.HexColor(SLATE), alignment=TA_CENTER)
    kpi_val = ParagraphStyle("KpiVal", fontName=f_bold, fontSize=10.6, leading=12.6, textColor=colors.HexColor(NAVY), alignment=TA_CENTER)

    # Wrapped table cell styles (eliminates overflow & header collisions)
    th_l = ParagraphStyle("THL", fontName=f_bold, fontSize=7.2, leading=9.1, textColor=colors.white, alignment=TA_LEFT)
    th_c = ParagraphStyle("THC", fontName=f_bold, fontSize=7.2, leading=9.1, textColor=colors.white, alignment=TA_CENTER)
    th_r = ParagraphStyle("THR", fontName=f_bold, fontSize=7.2, leading=9.1, textColor=colors.white, alignment=TA_RIGHT)
    td_l = ParagraphStyle("TDL", fontName=f_reg, fontSize=7.1, leading=9.0, textColor=colors.HexColor("#1E293B"), alignment=TA_LEFT)
    td_lb = ParagraphStyle("TDLB", fontName=f_bold, fontSize=7.1, leading=9.0, textColor=colors.HexColor("#0F172A"), alignment=TA_LEFT)
    td_c = ParagraphStyle("TDC", fontName=f_reg, fontSize=7.1, leading=9.0, textColor=colors.HexColor("#1E293B"), alignment=TA_CENTER)
    td_r = ParagraphStyle("TDR", fontName=f_reg, fontSize=7.1, leading=9.0, textColor=colors.HexColor("#1E293B"), alignment=TA_RIGHT)
    td_rb = ParagraphStyle("TDRB", fontName=f_bold, fontSize=7.1, leading=9.0, textColor=colors.HexColor("#0F172A"), alignment=TA_RIGHT)

    def _p(txt: str, st: ParagraphStyle) -> Paragraph:
        return Paragraph(txt, st)

    story: List[Any] = []

    # ---------------- PAGE 1: TITLE, ABSTRACT, KPI STRIP, SECTION 1 ----------------
    panel_banner_text = (
        f"DATA REGIME: CALIBRATED SYNTHETIC EQUITY PANEL ({data_source}, daily R² = {true_daily_r2*100:.2f}%) — "
        "CONTROLLED ANTI-LEAKAGE LABORATORY (OPTIONAL LIVE --stooq MODE AVAILABLE)"
        if is_synthetic
        else f"DATA REGIME: LIVE STOOQ DAILY US EQUITIES ({data_source}) — NOTE: CURATED BASKET HAS SURVIVORSHIP BIAS"
    )
    banner_tbl = Table([[_p(panel_banner_text, badge_style)]], colWidths=[7.2 * inch])
    banner_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FEF3C7" if is_synthetic else "#D1FAE5")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#F59E0B" if is_synthetic else "#10B981")),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 3.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
            ]
        )
    )
    story.append(banner_tbl)
    story.append(Spacer(1, 6))

    story.append(_p(meta["title"], title_style))
    story.append(
        _p(
            f"QuantPath Research Series  |  Universe: N = {meta['nAssets']} Equities, "
            f"T = {meta['nDays']} Days ({meta['oosDays']} OOS)  |  "
            f"Horizon: h = {horizon}d, Embargo: e = {embargo}d  |  "
            f"Cost: {cost_bps:.1f} bps Linear + Quadratic Impact (c<sub>q</sub> = {quad_coeff:.4f})",
            subtitle_style,
        )
    )
    story.append(HRFlowable(width="100%", thickness=1.2, color=colors.HexColor(NAVY), spaceAfter=7))

    n_dsr_trials = int(dsr_diag.get("nTrials", 7))
    best_tr = dsr_diag.get("bestTrial", {})
    data_label_abs = (
        f"calibrated <b>synthetic</b> 5-year multi-factor panel ({data_source})"
        if is_synthetic
        else f"live Stooq 5-year US equity panel ({data_source})"
    )
    abstract_text = (
        "<b>Abstract.</b> This monograph constructs and validates an end-to-end institutional "
        "cross-sectional statistical arbitrage pipeline designed to isolate five failure modes "
        "common in quantitative backtests: lookahead leakage, overlapping-label validation inflation, "
        "unregularized linear overfitting, sample-covariance ill-conditioning, and transaction-cost "
        f"blindness. Across a {data_label_abs} of N = {meta['nAssets']} equities "
        f"(T = {meta['nDays']} business days; {meta['oosDays']} strictly out-of-sample days), we "
        "engineer ten strictly causal point-in-time cross-sectional features and compare OLS, "
        f"QR-SVD L2 Ridge (inner Purged K-Fold {ridge_metric} tuning), a pure-NumPy depth-2 "
        "Gradient-Boosted Regression Tree (GBDT), and a strictly lagged Rank-IC Weighted Ensemble "
        "under Purged &amp; Embargoed Walk-Forward CV. Pairing the IC-Weighted Ensemble with "
        f"Marchenko–Pastur Random Matrix Theory (RMT) covariance denoising and a 2-block ADMM "
        "TC-aware convex optimizer yields an out-of-sample Net Sharpe Ratio of "
        f"<b>{hl['netSharpe']:.2f}</b> (Gross Sharpe {hl['grossSharpe']:.2f}), Mean 5-Day Rank IC of "
        f"<b>{hl['meanRankIC']:.4f}</b> (ICIR {hl['icir']:.2f}), Max Drawdown of "
        f"<b>{hl['maxDrawdown']*100:.1f}%</b>, Breakeven Linear Cost of "
        f"<b>{hl['breakevenCostBps']:.1f} bps</b>, and a Bailey–López de Prado Deflated Sharpe Ratio "
        f"(DSR) probability of <b>{hl['deflatedSharpeProb']*100:.1f}%</b> across M = {n_dsr_trials} "
        "strictly real backtested trials."
    )
    abs_tbl = Table([[_p(abstract_text, body_style)]], colWidths=[7.2 * inch])
    abs_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(LIGHT_BG)),
                ("BOX", (0, 0), (-1, -1), 0.7, colors.HexColor("#CBD5E1")),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
            ]
        )
    )
    story.append(abs_tbl)
    story.append(Spacer(1, 5))

    # Headline KPI Summary Strip
    kpi_data = [
        [
            _p(f"{hl['netSharpe']:.2f}", kpi_val),
            _p(f"{hl['deflatedSharpeProb']*100:.1f}%", kpi_val),
            _p(f"{hl['meanRankIC']:.4f}", kpi_val),
            _p(f"{hl['maxDrawdown']*100:.1f}%", kpi_val),
            _p(f"{hl['dailyTurnover']*100:.1f}%", kpi_val),
            _p(f"{hl['breakevenCostBps']:.1f} bps", kpi_val),
        ],
        [
            _p("OOS Net Sharpe", kpi_lbl),
            _p(f"DSR Prob (M={n_dsr_trials})", kpi_lbl),
            _p(f"Mean Rank IC ({horizon}d)", kpi_lbl),
            _p("Max Drawdown", kpi_lbl),
            _p("Daily 1-Way TO", kpi_lbl),
            _p("Breakeven TC", kpi_lbl),
        ],
    ]
    kpi_tbl = Table(kpi_data, colWidths=[1.2 * inch] * 6)
    kpi_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, 0), 4.5),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 3.5),
            ]
        )
    )
    story.append(kpi_tbl)
    story.append(Spacer(1, 5))

    story.append(_p("1. Research Motivation &amp; Market Microstructure Panel", h1_style))
    story.append(
        _p(
            "Empirical cross-sectional equity predictability operates in a low signal-to-noise "
            f"regime: single-day cross-sectional R² typically sits near 0.2%–0.4% (realized panel "
            f"daily R² = {true_daily_r2*100:.2f}% on data source <i>{data_source}</i>). Our "
            "calibrated synthetic research panel reproduces key stylized facts of institutional "
            "equity markets: a common market factor plus five sector modes, GARCH(1,1) conditional "
            "volatility clustering across systematic factors and idiosyncratic residuals, fat-tailed "
            "Student-t innovations (df = 6–7), and five causal alpha channels: volatility-scaled "
            "medium-term momentum (skip-5d), 5-day sector-neutral Ornstein–Uhlenbeck mean reversion, "
            "downside-minus-upside semivolatility asymmetry, a Campbell–Grossman–Wang (1993) "
            "liquidity-shock × reversal capitulation interaction, and a Daniel–Moskowitz (2016) "
            "volatility-regime × momentum persistence interaction.",
            body_style,
        )
    )
    story.append(
        _p(
            "<b>Transparency note on synthetic verification:</b> Because day-t synthetic returns are "
            "generated strictly from state variables through close of day t−1, the panel provides a "
            "controlled laboratory free of survivorship bias for validating estimator hygiene, RMT "
            "covariance cleaning, and execution drag. However, because the engineered features closely "
            "match the DGP state definitions, reported Sharpe ratios represent controlled-lab pipeline "
            "performance rather than live equity alpha discovery. Optional live daily US equity "
            "ingestion from Stooq (<i>--stooq</i>) uses strictly causal forward-fill (no backfill "
            "lookahead), subject to standard curated-basket survivorship caveats.",
            body_style,
        )
    )

    ridge_grid_str = (
        f"[{ridge_grid[0]:g} .. {ridge_grid[-1]:g}] ({len(ridge_grid)} pts)"
        if ridge_grid
        else "wide log grid"
    )
    cfg_rows = [
        [_p("Pipeline Component", th_l), _p("Institutional Specification (Dynamic Run Parameters)", th_l)],
        [
            _p("Equity Universe", td_lb),
            _p(
                f"N = {meta['nAssets']} stocks across 5 sectors; T = {meta['nDays']} business days "
                f"({warmup_days} warmup + {meta['oosDays']} OOS); source: <i>{data_source}</i>",
                td_l,
            ),
        ],
        [
            _p("Point-in-Time Features", td_lb),
            _p(
                "10 strictly causal features; tie-aware average cross-sectional Gaussian rank-norm "
                "(Φ<sup>−1</sup>), winsorized [−3, +3], mean = 0, std = 1 per date t",
                td_l,
            ),
        ],
        [
            _p("Validation Protocol", td_lb),
            _p(
                f"Purged &amp; Embargoed Walk-Forward CV ({n_folds} monthly refits, rolling {warmup_days}d "
                f"window, horizon h = {horizon}d, pre-test buffer e = {embargo}d)",
                td_l,
            ),
        ],
        [
            _p("Alpha Estimators", td_lb),
            _p(
                f"OLS Baseline; QR-SVD L2 Ridge (3-fold Purged CV, {ridge_metric}, α ∈ {ridge_grid_str}); "
                f"Depth-2 GBDT (M={gbdt_n_est}, η={gbdt_lr:g}, λ<sub>leaf</sub>={gbdt_l2:g}, "
                f"min_leaf={gbdt_min_leaf}); Lagged IC Ensemble",
                td_l,
            ),
        ],
        [
            _p("Risk &amp; Execution Model", td_lb),
            _p(
                f"{cov_win}d Marchenko–Pastur RMT + {ewma_hl:g}d EWMA Vol; 2-block ADMM TC-Aware QP "
                f"(γ={gamma_risk:g}, {cost_bps:.1f} bps linear + quad impact η={eta_impact:.4f}, "
                f"max_iter={admm_iter})",
                td_l,
            ),
        ],
        [
            _p("Portfolio Constraints", td_lb),
            _p(
                f"Dollar-neutral (Σ w<sub>i</sub> = 0), Gross leverage ‖w‖<sub>1</sub> ≤ {max_gross:.1f}, "
                f"Single-name cap |w<sub>i</sub>| ≤ {max_pos*100:.1f}% (exact KKT projection)",
                td_l,
            ),
        ],
    ]
    t1 = Table(cfg_rows, colWidths=[1.75 * inch, 5.45 * inch])
    t1.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 2.7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.7),
                ("LEFTPADDING", (0, 0), (-1, -1), 5.5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5.5),
            ]
        )
    )
    story.append(Spacer(1, 2))
    story.append(t1)
    story.append(_p("Table 1: Institutional architecture and strict anti-leakage parameters for this pipeline run.", caption_style))

    # ---------------- PAGE 2: CAUSAL FEATURES, PURGED CV & LEAKAGE PROOF ----------------
    story.append(PageBreak())
    story.append(_p("2. Strictly Causal Features &amp; Purged Walk-Forward Validation", h1_style))
    story.append(
        _p(
            "Every predictor x<sub>t,i</sub> is computed exclusively from returns, prices, and dollar volume "
            "available at or prior to the close of date t. At each date t independently, raw cross-sectional "
            "values are mapped to tie-aware average percentile ranks u<sub>t,i</sub> = (rank − 0.5) / N, "
            "transformed via the Gaussian quantile function Φ<sup>−1</sup>(u<sub>t,i</sub>), winsorized at "
            "[−3, +3], and standardized to zero mean and unit standard deviation. Average tie-breaking avoids "
            "index-order bias on discrete or forward-filled quotes without ever peeking at future dates.",
            body_style,
        )
    )
    story.append(
        _p(
            f"When predicting multi-day compounded forward returns y<sub>t,i</sub><sup>({horizon})</sup> "
            f"spanning [t+1, …, t+{horizon}], standard random K-fold cross-validation violates temporal "
            f"independence: adjacent dates t−1 and t+1 share (h−1)/h = {(horizon-1)/max(horizon,1)*100:.0f}% "
            "of the exact same return shocks as date t, while trailing rolling features remain strongly "
            "autocorrelated. Following López de Prado (2018), PurgedWalkForwardCV enforces the hard "
            "separation boundary <i>t<sub>train</sub> ≤ t<sub>test_start</sub> − h − e</i> with "
            f"horizon h = {horizon} and extra pre-test buffer e = {embargo} trading days "
            f"({horizon + embargo}-day strict exclusion gap before every test fold; inner PurgedKFold "
            "similarly purges and embargoes both sides of each validation block).",
            body_style,
        )
    )

    n_leak_trials = int(leak.get("nTrials", 10))
    naive_sd = float(leak.get("naiveKFoldNoiseSharpeStd", 0.0))
    purged_sd = float(leak.get("purgedWalkForwardNoiseSharpeStd", 0.0))
    story.append(_p("3. Empirical Proof: Catastrophic Leakage on Pure White Noise", h1_style))
    story.append(
        _p(
            "To quantify overlapping-label leakage, we execute a controlled Monte Carlo benchmark "
            f"(<i>run_leakage_experiment</i>, <b>n = {n_leak_trials} independent trials</b>) on "
            "<b>pure i.i.d. Gaussian white noise</b> (true R² = 0, zero predictability) with overlapping "
            f"{horizon}-day forward returns and trailing rolling features (5d/10d/20d returns and 20d vol). "
            "Crucially, feature standardization is fitted <b>strictly inside each training fold</b> so zero "
            "full-sample mean/std leakage contaminates the purged benchmark. To expose upper-bound "
            "nearest-neighbor temporal interpolation, this diagnostic fits a flexible per-asset RBF Kernel "
            "Ridge estimator (γ = 0.70, reg = 0.05)—distinct from the main pipeline's pooled linear and "
            "depth-2 tree estimators (which still exhibit spurious positive Sharpe under Naive K-Fold, "
            "albeit smaller in magnitude). Naive Random 5-Fold CV manufactures a mirage Sharpe of "
            f"<b>{leak['naiveKFoldNoiseSharpe']:+.2f} ± {naive_sd:.2f}</b> "
            f"(Rank IC = {leak['naiveKFoldNoiseIC']:+.4f}), whereas Purged &amp; Embargoed Walk-Forward CV "
            f"collapses to <b>{leak['purgedWalkForwardNoiseSharpe']:+.2f} ± {purged_sd:.2f}</b> "
            f"(Rank IC = {leak['purgedWalkForwardNoiseIC']:+.4f}), consistent with an unbiased zero-alpha null.",
            body_style,
        )
    )

    leak_rows = [
        [
            _p(f"Validation Protocol (White Noise, R² = 0, n = {n_leak_trials})", th_l),
            _p("Estimator", th_c),
            _p("OOS Sharpe (Mean ± SD)", th_c),
            _p("Mean Rank IC", th_c),
            _p("Diagnosis", th_l),
        ],
        [
            _p(f"Naive Random 5-Fold CV (h = {horizon}d overlapping)", td_l),
            _p("Per-asset RBF KRR", td_c),
            _p(f"<b>{leak['naiveKFoldNoiseSharpe']:+.2f}</b> ± {naive_sd:.2f}", td_c),
            _p(f"{leak['naiveKFoldNoiseIC']:+.4f}", td_c),
            _p("Catastrophic False Discovery (Leaked)", td_l),
        ],
        [
            _p(f"Purged &amp; Embargoed WF CV (h = {horizon}d, e = {embargo}d)", td_l),
            _p("Per-asset RBF KRR", td_c),
            _p(f"<b>{leak['purgedWalkForwardNoiseSharpe']:+.2f}</b> ± {purged_sd:.2f}", td_c),
            _p(f"{leak['purgedWalkForwardNoiseIC']:+.4f}", td_c),
            _p("Unbiased Null Behavior (~0)", td_l),
        ],
    ]
    t2 = Table(leak_rows, colWidths=[2.20 * inch, 1.05 * inch, 1.25 * inch, 0.85 * inch, 1.85 * inch])
    t2.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#FEF2F2")),
                ("BACKGROUND", (0, 2), (-1, 2), colors.HexColor("#F0FDFA")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(t2)
    story.append(
        _p(
            f"Table 2: Controlled pure white-noise leakage benchmark across n = {n_leak_trials} trials "
            "(strictly inside-fold feature standardization; zero transaction costs).",
            caption_style,
        )
    )
    story.append(Spacer(1, 5))

    story.append(Image(str(ic_img), width=7.2 * inch, height=2.33 * inch))
    story.append(
        _p(
            f"Figure 1: (Left) Cumulative OOS {horizon}d Spearman Rank IC across all four alpha models. "
            "(Center) Marginal single-day IC horizon decay IC(s<sub>t</sub>, r<sub>t+k</sub>) for k ∈ {1, 2, 5, 10, 20} "
            "with Ensemble cumulative [t+1..t+h] IC dashed on the right axis. "
            f"(Right) Pure white-noise leakage proof (n = {n_leak_trials} trials, ±1 SD bars).",
            caption_style,
        )
    )

    # ---------------- PAGE 3: ALPHA MODELS & OOS MODEL COMPARISON ----------------
    story.append(PageBreak())
    story.append(_p("4. Cross-Sectional Alpha Modeling &amp; Walk-Forward Comparison", h1_style))
    ridge_summary_txt = ", ".join(f"{int(float(k)):,}: {v}" for k, v in ridge_counts.items()) if ridge_counts else "interior"
    story.append(
        _p(
            "All four estimators are implemented in pure vectorized NumPy/SciPy and refitted every 21 trading "
            f"days across <b>{n_folds} strictly purged walk-forward folds</b> covering {meta['oosDays']} "
            "out-of-sample trading days. Unregularized OLS provides a transparent linear baseline. "
            f"QR-SVD L2 Ridge stabilizes collinear momentum and volatility weights by tuning α over "
            f"{ridge_grid_str} via inner 3-fold Purged K-Fold CV minimizing out-of-fold <b>{ridge_metric}</b> "
            "(avoiding the α → ∞ boundary degeneracy of scale-invariant Rank-IC tuning); across the "
            f"{n_folds} folds, selected α counts are {{{ridge_summary_txt}}}.",
            body_style,
        )
    )
    story.append(
        _p(
            "Linear models cannot capture multiplicative regime interactions unless hand-engineered. "
            "Our pure-NumPy vectorized Shallow GBDT fits depth-2 quantile-split regression trees "
            f"(<b>M = {gbdt_n_est} trees, learning rate η = {gbdt_lr:g}, L2 leaf shrinkage "
            f"λ<sub>leaf</sub> = {gbdt_l2:g}, min_leaf = {gbdt_min_leaf}, row subsampling "
            f"{gbdt_sub*100:.0f}%</b>) with exact left-closed histogram binning (bin ≤ b ⇔ x ≤ edge[b]) "
            "matching prediction routing on tied quantile boundaries. Finally, the IC-Weighted Ensemble "
            "blends standardized Ridge and GBDT signals using strictly causal EWMA Rank-IC weights lagged "
            f"by h = {horizon} trading days (halflife 63d, prior strength 15, floor weight 20%). "
            "Note that although the Ensemble achieves the highest 5-day Rank IC, slow-horizon persistence "
            "causes both linear and tree models to emphasize momentum/volatility features over fast "
            "5-day reversal, and single-seed portfolio drawdowns can differ from IC rank order.",
            body_style,
        )
    )

    m_rows = [
        [
            _p("Alpha Model", th_l),
            _p(f"Mean IC ({horizon}d)", th_r),
            _p("Daily ICIR", th_r),
            _p(f"HAC t (L={hac_lag})", th_r),
            _p("Gross SR", th_r),
            _p("Net SR", th_r),
            _p("Ann. TO", th_r),
            _p("Max DD", th_r),
        ]
    ]
    for idx_m, m in enumerate(results["models"]):
        is_last = idx_m == len(results["models"]) - 1
        st_l = td_lb if is_last else td_l
        st_r = td_rb if is_last else td_r
        m_rows.append(
            [
                _p(m["name"], st_l),
                _p(f"{m['meanRankIC']:.4f}", st_r),
                _p(f"{m['icir']:.2f}", st_r),
                _p(f"{m['icTStat']:.2f}", st_r),
                _p(f"{m['grossSharpe']:.2f}", st_r),
                _p(f"{m['netSharpe']:.2f}", st_r),
                _p(f"{m['annualTurnover']:.1f}×", st_r),
                _p(f"{m['maxDrawdown']*100:.1f}%", st_r),
            ]
        )

    t3 = Table(
        m_rows,
        colWidths=[1.76 * inch, 0.82 * inch, 0.72 * inch, 0.88 * inch, 0.74 * inch, 0.72 * inch, 0.76 * inch, 0.80 * inch],
    )
    t3.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#EFF6FF")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(Spacer(1, 3))
    story.append(t3)
    hh_note = (
        f" Reference Hansen–Hodrick equal-weight MA({hh_lag}) Ensemble t-stat = {hh_ens_t:.2f}."
        if hh_ens_t is not None
        else ""
    )
    story.append(
        _p(
            f"Table 3: Out-of-sample ({meta['oosDays']}d) alpha model comparison under identical RMT + TC-Aware ADMM "
            f"portfolio construction. HAC t-stats use Newey–West Bartlett SEs with L = {hac_lag} "
            f"(3×(h−1) to avoid L = h−1 Bartlett downweighting bias).{hh_note}",
            caption_style,
        )
    )

    story.append(Spacer(1, 5))
    story.append(_p("GBDT Feature Attribution &amp; Horizon Structure", h1_style))
    top_feats = feature_importances[:6]
    fi_rows = [
        [
            _p("Top GBDT Feature", th_l),
            _p("Split Gain Share", th_r),
            _p("Economic Microstructure Mechanism", th_l),
        ]
    ]
    mech_map = {
        "rev_5d_sec": "5-day sector-neutral OU liquidity reversal &amp; capitulation bounce",
        "rev_2d_sec": "Ultra-short-term inventory-imbalance mean reversion",
        "mom_63_5_vol": "Volatility-scaled medium-term trend persistence (skip-5d)",
        "mom_21_5_vol": "1-month risk-adjusted drift continuation",
        "vol_shock_5_63": "Abnormal dollar-volume surge conditioning reversal amplitude",
        "vol_asym_21d": "Downside-minus-upside semivolatility tail-risk penalty",
        "vol_21d": "Volatility regime conditioning momentum decay (Daniel–Moskowitz)",
        "vol_ratio_5_63": "Short-to-long volatility expansion regime indicator",
        "amihud_21d": "Amihud price-impact illiquidity proxy",
        "hl_range_ratio": "Intraday high-low range dispersion expansion",
    }
    for item in top_feats:
        fname = item["feature"]
        fi_rows.append(
            [
                _p(fname, td_lb),
                _p(f"{item['importance']*100:.1f}%", td_r),
                _p(mech_map.get(fname, "Cross-sectional factor"), td_l),
            ]
        )

    t3b = Table(fi_rows, colWidths=[1.50 * inch, 1.15 * inch, 4.55 * inch])
    t3b.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(TEAL)),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 4.0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.0),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(t3b)
    story.append(
        _p(
            f"Table 4: Average walk-forward split-gain attribution of the Depth-2 GBDT across {n_folds} folds. "
            f"Training on h = {horizon}d targets favors persistent momentum/volatility signals over fast 5d reversal.",
            caption_style,
        )
    )

    # Compact Marginal vs Cumulative IC Table on Page 3 (uses remaining whitespace cleanly)
    ic_cum = results.get("icCumulative", [])
    if results.get("icDecay"):
        story.append(Spacer(1, 5))
        story.append(_p("Marginal Single-Day Decay vs. Cumulative Forward Rank IC", h1_style))
        cum_map = {int(r["horizon"]): r for r in ic_cum}
        ic_tbl_rows = [
            [
                _p("Lag / Horizon", th_c),
                _p("Ridge 1d IC(t+k)", th_r),
                _p("GBDT 1d IC(t+k)", th_r),
                _p("Ens 1d IC(t+k)", th_r),
                _p("Ridge Cum [1..h]", th_r),
                _p("GBDT Cum [1..h]", th_r),
                _p("Ens Cum [1..h]", th_r),
            ]
        ]
        for row in results["icDecay"]:
            hk = int(row["horizon"])
            cr = cum_map.get(hk)
            ic_tbl_rows.append(
                [
                    _p(f"k = {hk}d", td_c),
                    _p(f"{row['ridgeIC']:.4f}", td_r),
                    _p(f"{row['gbdtIC']:.4f}", td_r),
                    _p(f"{row['ensembleIC']:.4f}", td_rb),
                    _p(f"{cr['ridgeIC']:.4f}" if cr else "—", td_r),
                    _p(f"{cr['gbdtIC']:.4f}" if cr else "—", td_r),
                    _p(f"{cr['ensembleIC']:.4f}" if cr else "—", td_rb),
                ]
            )
        t_ic = Table(
            ic_tbl_rows,
            colWidths=[1.02 * inch] + [1.03 * inch] * 6,
        )
        t_ic.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                    ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (-1, -1), 3.6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(t_ic)
        story.append(
            _p(
                "Table 4b: Marginal single-day IC(s<sub>t</sub>, r<sub>t+k</sub>) decays with lag k, whereas "
                "cumulative multi-day IC(s<sub>t</sub>, r<sub>t+1..t+h</sub>) grows roughly with √h due to "
                "persistent momentum/volatility components.",
                caption_style,
            )
        )

    # ---------------- PAGE 4: RMT COVARIANCE DENOISING ----------------
    story.append(PageBreak())
    story.append(_p("5. Random Matrix Theory (RMT) Covariance Denoising", h1_style))
    story.append(
        _p(
            f"Estimating an N × N = {meta['nAssets']} × {meta['nAssets']} sample covariance matrix from a "
            f"trailing T<sub>w</sub> = {cov_win}-day rolling window requires N(N+1)/2 = "
            f"{meta['nAssets']*(meta['nAssets']+1)//2:,} parameters at aspect ratio q = N / T<sub>w</sub> = "
            f"<b>{rmt['qRatio']:.4f}</b>. By the Marchenko–Pastur theorem (1967), eigenvalues of a pure-noise "
            "correlation matrix spread continuously across [λ<sub>−</sub>, λ<sub>+</sub>] = σ²(1 ± √q)². "
            "In mean-variance optimization, inverting noisy tiny eigenvalues near λ<sub>−</sub> massively "
            "overweights spurious low-variance directions, inflating out-of-sample risk and turnover.",
            body_style,
        )
    )
    gmv_raw_252 = float(gmv_decomp.get("rawCorrSampleVol252d", rmt["oosRealizedVolSample"]))
    gmv_rmt_252 = float(gmv_decomp.get("rmtCorrSampleVol252d", rmt["oosRealizedVolRmt"]))
    gmv_raw_21 = float(gmv_decomp.get("rawCorrEwmaVol21d", rmt["oosRealizedVolSample"]))
    gmv_rmt_21 = float(gmv_decomp.get("rmtCorrEwmaVol21d", rmt["oosRealizedVolRmt"]))
    mkw_vol_smp = rmt.get("markowitzRealizedVolSample")
    mkw_vol_rmt_notc = rmt.get("markowitzRealizedVolRmtNoTc")
    mkw_vol_rmt_tc = rmt.get("markowitzRealizedVolRmtTc")

    story.append(
        _p(
            f"At every OOS date t, we decompose the rolling {cov_win}-day sample correlation matrix "
            "C<sub>t</sub> = V Λ V<sup>⊤</sup>, estimate the iterative Laloux–Potters bulk variance "
            "σ²<sub>bulk</sub>, and apply <b>Constant-Residual Eigenvalue Clipping</b>: all eigenvalues "
            f"below λ<sub>+</sub> ≈ <b>{rmt['lambdaPlus']:.3f}</b> are replaced by their constant mean, "
            "preserving tr(C<sub>RMT,t</sub>) = N while retaining systematic market and sector modes intact. "
            f"Re-normalizing the diagonal to exact 1 and rescaling by {ewma_hl:g}-day EWMA asset volatilities "
            "yields Σ<sub>RMT,t</sub>, cutting median condition number from "
            f"<b>{rmt['rawConditionNumber']:.1f}</b> to <b>{rmt['rmtConditionNumber']:.1f}</b> "
            f"({rmt['rawConditionNumber']/max(rmt['rmtConditionNumber'], 1e-6):.1f}× reduction). "
            "To avoid confounding correlation clipping with EWMA volatility scaling—and to separate pure "
            "covariance noise from box-constraint caps—Table 5 reports both the full 2×2 unconstrained "
            "<b>zero-alpha Global Minimum-Variance (GMV, 1<sup>⊤</sup>w = 1)</b> decomposition and the "
            f"<b>alpha-driven constrained Markowitz (|w<sub>i</sub>| ≤ {max_pos*100:.0f}%)</b> realized volatilities.",
            body_style,
        )
    )

    rmt_rows = [
        [_p("RMT / Volatility Diagnostic Metric", th_l), _p("Value", th_r), _p("Statistical Interpretation", th_l)],
        [
            _p("Aspect Ratio q = N / T<sub>w</sub>", td_l),
            _p(f"{rmt['qRatio']:.4f}", td_r),
            _p(f"High-dimensional regime (N = {meta['nAssets']}, T<sub>w</sub> = {cov_win})", td_l),
        ],
        [
            _p("Marchenko–Pastur Upper Edge λ<sub>+</sub>", td_l),
            _p(f"{rmt['lambdaPlus']:.3f}", td_r),
            _p("Bulk noise cutoff separating true systematic factor modes", td_l),
        ],
        [
            _p("Median Raw Sample Cov κ(Σ)", td_l),
            _p(f"{rmt['rawConditionNumber']:.1f}", td_r),
            _p("Severe smallest-eigenvalue estimation-noise amplification", td_l),
        ],
        [
            _p("Median RMT Denoised Cov κ(Σ<sub>RMT</sub>)", td_l),
            _p(f"{rmt['rmtConditionNumber']:.1f}", td_rb),
            _p(
                f"{rmt['rawConditionNumber']/max(rmt['rmtConditionNumber'], 1e-6):.2f}× lower condition number",
                td_l,
            ),
        ],
        [
            _p("GMV OOS Vol — Raw Corr + 252d Vol", td_l),
            _p(f"{gmv_raw_252*100:.2f}%", td_r),
            _p("Unconstrained zero-alpha baseline (1<sup>⊤</sup>w = 1)", td_l),
        ],
        [
            _p("GMV OOS Vol — RMT Corr + 252d Vol", td_lb),
            _p(f"{gmv_rmt_252*100:.2f}%", td_rb),
            _p(f"Pure RMT clipping gain ({(gmv_rmt_252-gmv_raw_252)*100:+.2f} pp vs raw+252d)", td_l),
        ],
        [
            _p("GMV OOS Vol — Raw Corr + 21d EWMA Vol", td_l),
            _p(f"{gmv_raw_21*100:.2f}%", td_r),
            _p(f"Pure EWMA vol effect ({(gmv_raw_21-gmv_raw_252)*100:+.2f} pp vs raw+252d)", td_l),
        ],
        [
            _p("GMV OOS Vol — RMT Corr + 21d EWMA Vol", td_l),
            _p(f"{gmv_rmt_21*100:.2f}%", td_rb),
            _p(f"Combined Σ<sub>RMT</sub> zero-alpha GMV ({(gmv_rmt_21-gmv_raw_252)*100:+.2f} pp)", td_l),
        ],
    ]
    if mkw_vol_smp is not None and mkw_vol_rmt_notc is not None and mkw_vol_rmt_tc is not None:
        rmt_rows.append(
            [
                _p("Alpha Markowitz Vol (Sample / RMT / RMT+TC)", td_l),
                _p(f"{mkw_vol_smp*100:.2f}% / {mkw_vol_rmt_notc*100:.2f}% / {mkw_vol_rmt_tc*100:.2f}%", td_r),
                _p(f"Constrained dollar-neutral (|w<sub>i</sub>| ≤ {max_pos*100:.0f}% caps extreme leverage)", td_l),
            ]
        )

    t4 = Table(rmt_rows, colWidths=[2.55 * inch, 1.35 * inch, 3.30 * inch])
    t4.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 3.6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.6),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(Spacer(1, 3))
    story.append(t4)
    story.append(
        _p(
            "Table 5: RMT spectral conditioning, 2×2 unconstrained zero-alpha GMV OOS volatility decomposition, "
            "and constrained alpha-driven Markowitz realized volatilities.",
            caption_style,
        )
    )
    story.append(Spacer(1, 5))

    story.append(Image(str(rmt_img), width=7.2 * inch, height=2.60 * inch))
    story.append(
        _p(
            "Figure 2: (Left) Empirical correlation eigenvalue bulk (truncated view) vs. mass-matched "
            "Marchenko–Pastur PDF. (Right) Rolling covariance condition numbers κ(Σ) vs. κ(Σ<sub>RMT</sub>) "
            f"across the {meta['oosDays']}-day OOS window.",
            caption_style,
        )
    )

    # ---------------- PAGE 5: PORTFOLIO CONSTRUCTION, ABLATION, TEARSHEET & DSR ----------------
    story.append(PageBreak())
    story.append(_p("6. TC-Aware Convex Portfolio Construction &amp; Ablation Tearsheet", h1_style))
    story.append(
        _p(
            "Scaling standardized ensemble scores into daily expected returns via Grinold's Fundamental Law "
            "(α<sub>t,i</sub> = IC<sub>scale</sub> · σ<sub>t,i</sub> · z<sub>t,i</sub>), we solve the "
            "strictly convex program max<sub>w∈C</sub> α<sub>t</sub><sup>⊤</sup>w − "
            "(γ/2) w<sup>⊤</sup>Σ<sub>RMT,t</sub>w − λ<sub>tc</sub>‖w − w<sub>t−1</sub>‖<sub>1</sub> − "
            "(η/2)‖w − w<sub>t−1</sub>‖<sub>2</sub>² via 2-block ADMM "
            f"(max_iter = {admm_iter}; FISTA max_iter = {fista_iter} for no-TC benchmarks) with exact KKT "
            f"Euclidean projection onto C = {{Σ w<sub>i</sub> = 0, ‖w‖<sub>1</sub> ≤ {max_gross:.1f}, "
            f"|w<sub>i</sub>| ≤ {max_pos:.2f}}}. The L1 turnover term generates a Constantinides no-trade "
            f"band suppressing noisy micro-rebalances; η = 2 c<sub>q</sub> = {eta_impact:.4f} matches the "
            "simulator's quadratic market impact penalty identically.",
            body_style,
        )
    )

    story.append(Image(str(tearsheet_img), width=7.2 * inch, height=4.42 * inch))
    story.append(
        _p(
            f"Figure 3: Out-of-sample ({meta['oosDays']} trading days) cumulative net/gross equity curves "
            "(including RMT No-TC ablation), underwater drawdowns, rolling 63d Net Sharpe, and realized turnover.",
            caption_style,
        )
    )

    # Table 6: Portfolio Construction Ablation (separating RMT vs TC penalty gains)
    if ablation:
        ab_rows = [
            [
                _p("Portfolio Constructor (Same Ensemble Alpha)", th_l),
                _p("Gross SR", th_r),
                _p("Net SR", th_r),
                _p("Ann. Vol", th_r),
                _p("Daily TO", th_r),
                _p("3y Lin TC", th_r),
                _p("3y Quad TC", th_r),
                _p("Max DD", th_r),
            ]
        ]
        for row in ablation:
            is_opt = "Optimal" in str(row["name"])
            sl = td_lb if is_opt else td_l
            sr = td_rb if is_opt else td_r
            ab_rows.append(
                [
                    _p(str(row["name"]), sl),
                    _p(f"{row['grossSharpe']:.2f}", sr),
                    _p(f"{row['netSharpe']:.2f}", sr),
                    _p(f"{row['realizedAnnVol']*100:.2f}%", sr),
                    _p(f"{row['dailyTurnover']*100:.2f}%", sr),
                    _p(f"{row['totalLinearCost']*100:.2f}%", sr),
                    _p(f"{row['totalQuadCost']*100:.2f}%", sr),
                    _p(f"{row['maxDrawdown']*100:.1f}%", sr),
                ]
            )
        t6 = Table(
            ab_rows,
            colWidths=[2.24 * inch, 0.68 * inch, 0.66 * inch, 0.70 * inch, 0.70 * inch, 0.74 * inch, 0.76 * inch, 0.72 * inch],
        )
        t6.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                    ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (-1, -1), 3.4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.4),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4.5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4.5),
                ]
            )
        )
        story.append(t6)
        ab_map = {str(r["name"]): r for r in ablation}
        smp_r = ab_map.get("Sample-Cov Markowitz (No TC)")
        rmt_r = ab_map.get("RMT Markowitz (No TC)")
        opt_r = ab_map.get("RMT + TC-Aware ADMM (Optimal)")
        delta_txt = ""
        if smp_r and rmt_r and opt_r:
            delta_txt = (
                f" Pure RMT adds {rmt_r['netSharpe'] - smp_r['netSharpe']:+.2f} Net SR; "
                f"TC-aware ADMM adds {opt_r['netSharpe'] - rmt_r['netSharpe']:+.2f} Net SR."
            )
        story.append(
            _p(
                f"Table 6: Portfolio construction ablation at {cost_bps:.1f} bps one-way linear cost "
                f"+ quadratic impact (c<sub>q</sub> = {quad_coeff:.4f}).{delta_txt}",
                caption_style,
            )
        )

    story.append(_p("7. Real-Trial Multiple-Testing Control (DSR) &amp; Limitations", h1_style))
    sr0_ann = float(dsr_diag.get("sr0Ann", 0.0))
    mean_corr = float(dsr_diag.get("meanPairwiseReturnCorr", 0.0))
    best_name = str(best_tr.get("name", "Best Trial"))
    best_sr = float(best_tr.get("netSharpe", hl["netSharpe"]))
    best_dsr = float(best_tr.get("dsrProb", hl["deflatedSharpeProb"]))
    story.append(
        _p(
            "Evaluating the Bailey–López de Prado (2014) Deflated Sharpe Ratio across all "
            f"<b>M = {n_dsr_trials} strictly real backtested strategy trials</b> (zero synthetic or "
            f"interpolated multipliers; trial variance lower-bounded by exact null 1/T; EVT annualized "
            f"hurdle SR<sub>0</sub> = <b>{sr0_ann:.2f}</b>) yields DSR = "
            f"<b>{hl['deflatedSharpeProb']*100:.1f}%</b> for the headline IC-Weighted Ensemble "
            f"(Net SR = {hl['netSharpe']:.2f}) and DSR = <b>{best_dsr*100:.1f}%</b> for the highest-Sharpe "
            f"trial ({best_name}, Net SR = {best_sr:.2f}). Mean pairwise daily net-return correlation "
            f"across the {n_dsr_trials} trials is ρ<sub>avg</sub> = {mean_corr:.2f}, so effective independent trials "
            f"satisfy N<sub>eff</sub> &lt; {n_dsr_trials} (making the independent-trial EVT hurdle slightly "
            "conservative relative to correlated alternatives). Steady-state daily one-way turnover is "
            f"<b>{hl['dailyTurnover']*100:.1f}%</b> with arithmetic breakeven linear cost "
            f"<b>{hl['breakevenCostBps']:.1f} bps</b> ({hl['breakevenCostBps']/max(cost_bps, 1e-6):.1f}× "
            f"the assumed {cost_bps:g} bps linear schedule). Key limitations for production deployment "
            "include short-borrow/financing fees, ADV-scaled square-root impact, and validation on "
            "survivorship-bias-free historical panels (CRSP/Compustat).",
            body_style,
        )
    )

    hf_cb = _make_header_footer(f_reg, is_synthetic=is_synthetic)
    doc.build(story, onFirstPage=hf_cb, onLaterPages=hf_cb)
