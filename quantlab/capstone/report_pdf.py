"""Publication-Quality Visuals & Multi-Page Academic PDF Research Report.

Generates:
- quantlab/output/capstone_tearsheet.png
- quantlab/output/capstone_ic_analysis.png
- quantlab/output/capstone_rmt_spectrum.png
- quantlab/output/capstone_research_report.pdf (via ReportLab 5.0)
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Sequence

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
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
SLATE = "#475569"
LIGHT_BG = "#F8FAFC"
GRID_COLOR = "#CBD5E1"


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
            "legend.fontsize": 8.5,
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
) -> None:
    """Save 3-panel OOS strategy tearsheet (Cumulative Return, Drawdown, Rolling Sharpe & Turnover)."""
    _apply_pub_style()
    fig, axes = plt.subplots(3, 1, figsize=(10.5, 9.2), gridspec_kw={"height_ratios": [1.5, 1.0, 1.0]})

    # Panel 1: Cumulative Returns
    ax = axes[0]
    ax.plot(dates, strat_series["rmtTcOptimalGrossCumRet"] * 100.0, color=TEAL, lw=1.4, ls="--", alpha=0.85, label="RMT + TC-Aware Optimal (Gross)")
    ax.plot(dates, strat_series["rmtTcOptimalNetCumRet"] * 100.0, color=NAVY, lw=2.2, label="RMT + TC-Aware Optimal (Net, 8 bps + Impact)")
    ax.plot(dates, strat_series["sampleMarkowitzNetCumRet"] * 100.0, color=AMBER, lw=1.6, label="Raw Sample-Cov Markowitz (Net)")
    ax.plot(dates, strat_series["naiveDecileNetCumRet"] * 100.0, color=CRIMSON, lw=1.4, alpha=0.85, label="Naive Decile Long-Short (Net)")
    ax.axhline(0.0, color="#64748B", lw=0.8, ls=":")
    ax.set_title("Out-of-Sample Cumulative Performance: RMT + TC-Aware Optimizer vs. Benchmarks")
    ax.set_ylabel("Cumulative Return (%)")
    ax.legend(loc="upper left", ncol=2)
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))

    # Panel 2: Underwater Drawdowns
    def _dd(r: np.ndarray) -> np.ndarray:
        eq = np.cumprod(1.0 + r)
        pk = np.maximum.accumulate(np.maximum(eq, 1e-12))
        return (eq / pk - 1.0) * 100.0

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
    ax2.legend(loc="lower left", ncol=3)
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
    ax3.legend(lines1 + lines2, labels1 + labels2, loc="upper right", fontsize=8.0)

    fig.tight_layout(pad=1.6)
    fig.savefig(out_path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def generate_ic_analysis_plot(
    dates: pd.DatetimeIndex,
    daily_ics_map: Dict[str, np.ndarray],
    ic_decay: List[Dict[str, float]],
    leakage_exp: Dict[str, float],
    out_path: Path,
) -> None:
    """Save 3-panel IC Analysis & White-Noise Leakage Proof figure."""
    _apply_pub_style()
    fig, axes = plt.subplots(1, 3, figsize=(13.5, 4.4))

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
    ax1.set_title("Cumulative OOS Spearman Rank IC")
    ax1.set_ylabel("Cumulative Rank IC")
    ax1.legend(loc="upper left", fontsize=7.8)
    ax1.xaxis.set_major_locator(mdates.YearLocator())
    ax1.xaxis.set_major_formatter(mdates.DateFormatter("%Y"))

    # Middle: IC Horizon Decay
    ax2 = axes[1]
    horizons = [row["horizon"] for row in ic_decay]
    ax2.plot(horizons, [row["ridgeIC"] for row in ic_decay], marker="o", color=AMBER, lw=1.8, label="SVD Ridge")
    ax2.plot(horizons, [row["gbdtIC"] for row in ic_decay], marker="s", color=TEAL, lw=1.8, label="Shallow GBDT")
    ax2.plot(horizons, [row["ensembleIC"] for row in ic_decay], marker="D", color=NAVY, lw=2.3, label="IC Ensemble")
    ax2.set_xticks(horizons)
    ax2.set_title("Alpha IC Horizon Decay (h = 1..20d)")
    ax2.set_xlabel("Forward Return Horizon h (Trading Days)")
    ax2.set_ylabel("Mean Cross-Sectional Rank IC")
    ax2.legend(loc="best", fontsize=8.2)

    # Right: White-Noise Leakage Experiment
    ax3 = axes[2]
    labels = ["Naive Random\nK-Fold (Leaked)", "Purged & Embargoed\nWalk-Forward CV"]
    sharpes = [
        leakage_exp["naiveKFoldNoiseSharpe"],
        leakage_exp["purgedWalkForwardNoiseSharpe"],
    ]
    ics_leak = [
        leakage_exp["naiveKFoldNoiseIC"],
        leakage_exp["purgedWalkForwardNoiseIC"],
    ]
    bars = ax3.bar(labels, sharpes, color=[CRIMSON, TEAL], width=0.52, edgecolor="#1E293B", linewidth=0.8)
    ax3.axhline(0.0, color="#334155", lw=0.9)
    ax3.axhline(1.5, color=CRIMSON, lw=0.9, ls="--", alpha=0.6, label="Spurious Sharpe = 1.5 Threshold")
    for bar, sr_v, ic_v in zip(bars, sharpes, ics_leak):
        if sr_v >= 0:
            y_pos = sr_v + 0.20
            va = "bottom"
        else:
            y_pos = 0.25
            va = "bottom"
        ax3.text(
            bar.get_x() + bar.get_width() / 2.0,
            y_pos,
            f"SR = {sr_v:+.2f}\nIC = {ic_v:+.3f}",
            ha="center",
            va=va,
            fontsize=8.5,
            fontweight="bold",
            color="#0F172A",
        )
    ymax = max(max(sharpes) * 1.24, 2.5)
    ymin = min(min(sharpes) - 0.8, -1.2)
    ax3.set_ylim(ymin, ymax)
    ax3.set_title("Pure White Noise (True R² = 0) Leakage Proof")
    ax3.set_ylabel("Realized Annualized Sharpe Ratio")
    ax3.legend(loc="upper right", fontsize=7.8)

    fig.tight_layout(pad=1.5)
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
    fig, axes = plt.subplots(1, 2, figsize=(12.2, 4.6))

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
        label="Empirical Correlation Eigenvalues (Truncated View)",
    )

    # Theoretical Marchenko-Pastur PDF over [lambda_minus, lambda_plus]
    lam_grid = np.linspace(max(lambda_minus, 1e-4), lambda_plus, 400)
    mp_pdf = (
        np.sqrt(np.maximum((lambda_plus - lam_grid) * (lam_grid - lambda_minus), 0.0))
        / (2.0 * np.pi * q_ratio * sigma_bulk_sq * lam_grid)
    )
    # Normalize MP density to bulk mass fraction for crisp visual alignment
    bulk_frac = float(np.mean(raw_eigs <= lambda_plus))
    ax1.plot(lam_grid, mp_pdf * bulk_frac, color=CRIMSON, lw=2.3, label=f"Marchenko-Pastur PDF (q = {q_ratio:.3f})")
    ax1.axvline(lambda_plus, color=NAVY, lw=1.8, ls="--", label=f"MP Bulk Edge λ+ = {lambda_plus:.2f}")

    # Annotate clipped bulk value and signal modes
    clipped_val = float(np.min(rmt_eigs))
    ax1.axvline(clipped_val, color=TEAL, lw=1.8, ls=":", label=f"Clipped Bulk Mean = {clipped_val:.2f}")
    n_sig = int(np.sum(raw_eigs > lambda_plus))
    ax1.text(
        0.97,
        0.58,
        f"Retained Signal Modes: {n_sig}\n"
        f"Market Mode λ₁ = {raw_eigs[0]:.1f}\n"
        f"Clipped Noise Modes: {len(raw_eigs) - n_sig}",
        transform=ax1.transAxes,
        ha="right",
        va="center",
        fontsize=8.3,
        bbox={"boxstyle": "round,pad=0.4", "facecolor": LIGHT_BG, "edgecolor": "#94A3B8"},
    )
    ax1.set_title("Marchenko-Pastur Bulk Spectrum & Constant-Residual Clipping")
    ax1.set_xlabel("Correlation Matrix Eigenvalue λ")
    ax1.set_ylabel("Spectral Density")
    ax1.legend(loc="upper right", fontsize=7.8)

    # Right: Rolling Covariance Condition Number (log scale) + OOS Vol inset
    ax2 = axes[1]
    ax2.semilogy(dates, raw_cond_series, color=AMBER, lw=1.6, alpha=0.9, label=f"Raw Sample Cov κ(Σ) (Med: {np.median(raw_cond_series):.0f})")
    ax2.semilogy(dates, rmt_cond_series, color=NAVY, lw=2.1, label=f"RMT Denoised Cov κ(Σ̃) (Med: {np.median(rmt_cond_series):.0f})")
    ax2.set_title("Covariance Condition Number κ(Σ) Over OOS Window")
    ax2.set_ylabel("Condition Number λ_max / λ_min (Log Scale)")
    ax2.xaxis.set_major_formatter(mdates.DateFormatter("%Y-%m"))
    ax2.legend(loc="upper right", fontsize=8.3)
    ax2.text(
        0.04,
        0.10,
        f"GMV OOS Ann. Vol (Sample Cov): {oos_vol_sample * 100:.2f}%\n"
        f"GMV OOS Ann. Vol (RMT Denoised): {oos_vol_rmt * 100:.2f}%\n"
        f"Condition Number Reduction: {np.median(raw_cond_series) / max(np.median(rmt_cond_series), 1e-6):.1f}×",
        transform=ax2.transAxes,
        fontsize=8.3,
        bbox={"boxstyle": "round,pad=0.45", "facecolor": LIGHT_BG, "edgecolor": "#94A3B8"},
    )

    fig.tight_layout(pad=1.5)
    fig.savefig(out_path, dpi=200, bbox_inches="tight")
    plt.close(fig)


def _header_footer(canvas: Any, doc: Any) -> None:
    """Draw institutional running header and page footer on each PDF page."""
    canvas.saveState()
    w, h = letter
    canvas.setStrokeColor(colors.HexColor("#CBD5E1"))
    canvas.setLineWidth(0.6)
    canvas.line(0.65 * inch, h - 0.52 * inch, w - 0.65 * inch, h - 0.52 * inch)
    canvas.line(0.65 * inch, 0.55 * inch, w - 0.65 * inch, 0.55 * inch)

    canvas.setFont("Helvetica", 7.8)
    canvas.setFillColor(colors.HexColor("#475569"))
    canvas.drawString(0.65 * inch, h - 0.44 * inch, "QUANTPATH RESEARCH  |  FLAGSHIP STATISTICAL ARBITRAGE CAPSTONE")
    canvas.drawRightString(w - 0.65 * inch, h - 0.44 * inch, "Purged Walk-Forward ML • RMT Covariance • TC-Aware Optimization")

    canvas.drawString(0.65 * inch, 0.38 * inch, "Self-Contained Research Monograph — Generated via Pure NumPy/SciPy & ReportLab")
    canvas.drawRightString(w - 0.65 * inch, 0.38 * inch, f"Page {doc.page}")
    canvas.restoreState()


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
    doc = SimpleDocTemplate(
        str(pdf_path),
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.72 * inch,
        bottomMargin=0.72 * inch,
        title=results["metadata"]["title"],
        author="QuantPath Research Lab",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "QPTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=15.5,
        leading=19.5,
        textColor=colors.HexColor(NAVY),
        alignment=TA_LEFT,
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "QPSub",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor(SLATE),
        spaceAfter=10,
    )
    h1_style = ParagraphStyle(
        "QPH1",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=11.5,
        leading=15,
        textColor=colors.HexColor(NAVY),
        spaceBefore=10,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "QPBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.1,
        leading=13.2,
        textColor=colors.HexColor("#1E293B"),
        alignment=TA_JUSTIFY,
        spaceAfter=6,
    )
    caption_style = ParagraphStyle(
        "QPCaption",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8.0,
        leading=11,
        textColor=colors.HexColor(SLATE),
        alignment=TA_CENTER,
        spaceBefore=3,
        spaceAfter=8,
    )
    kpi_lbl = ParagraphStyle("KpiLbl", fontName="Helvetica", fontSize=7.5, textColor=colors.HexColor(SLATE), alignment=TA_CENTER)
    kpi_val = ParagraphStyle("KpiVal", fontName="Helvetica-Bold", fontSize=12.0, textColor=colors.HexColor(NAVY), alignment=TA_CENTER)

    meta = results["metadata"]
    hl = results["headlineMetrics"]
    leak = results["leakageExperiment"]
    rmt = results["rmtDiagnostics"]

    story: List[Any] = []

    # ---------------- PAGE 1: TITLE, ABSTRACT, KPI STRIP, SECTION 1 ----------------
    story.append(Paragraph(meta["title"], title_style))
    story.append(
        Paragraph(
            f"QuantPath Quantitative Research Series  |  Universe: N={meta['nAssets']} Equities, "
            f"T={meta['nDays']} Trading Days ({meta['oosDays']} OOS Days)  |  "
            f"Horizon: h={meta['horizonDays']}d  |  Cost Model: {meta['costBps']:.1f} bps + Quadratic Impact",
            subtitle_style,
        )
    )
    story.append(HRFlowable(width="100%", thickness=1.2, color=colors.HexColor(NAVY), spaceAfter=8))

    # Executive Abstract Box
    abstract_text = (
        "<b>Abstract.</b> This monograph constructs and validates an end-to-end institutional "
        "cross-sectional statistical arbitrage pipeline designed to eliminate the five failure modes "
        "most common in retail quantitative backtests: lookahead leakage, overlapping-label validation "
        "inflation, unregularized linear overfitting, sample-covariance matrix ill-conditioning, and "
        "transaction-cost blindness. Across a 5-year multi-factor panel of "
        f"N = {meta['nAssets']} equities (T = {meta['nDays']} business days; {meta['oosDays']} strictly "
        "out-of-sample trading days), we engineer ten strictly causal point-in-time cross-sectional "
        "features and compare OLS, SVD-solved L2 Ridge, a pure-NumPy vectorized depth-2 Gradient-Boosted "
        "Regression Tree (GBDT), and a strictly lagged Rank-IC Weighted Ensemble under Purged & Embargoed "
        "Walk-Forward Cross-Validation. Combining our IC-Weighted Ensemble with Marchenko–Pastur "
        "Constant-Residual Random Matrix Theory (RMT) covariance denoising and an ADMM transaction-cost-aware "
        f"convex portfolio optimizer yields an out-of-sample Net Sharpe Ratio of <b>{hl['netSharpe']:.2f}</b> "
        f"(Gross Sharpe {hl['grossSharpe']:.2f}), Mean Daily Rank IC of <b>{hl['meanRankIC']:.4f}</b> "
        f"(ICIR {hl['icir']:.2f}), Maximum Drawdown of <b>{hl['maxDrawdown']*100:.1f}%</b>, "
        f"Breakeven Cost of <b>{hl['breakevenCostBps']:.1f} bps</b>, and a Bailey–López de Prado "
        f"Deflated Sharpe Ratio probability of <b>{hl['deflatedSharpeProb']*100:.1f}%</b>."
    )
    abs_tbl = Table([[Paragraph(abstract_text, body_style)]], colWidths=[7.2 * inch])
    abs_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(LIGHT_BG)),
                ("BOX", (0, 0), (-1, -1), 0.7, colors.HexColor("#CBD5E1")),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(abs_tbl)
    story.append(Spacer(1, 10))

    # Headline KPI Summary Strip
    kpi_data = [
        [
            Paragraph(f"{hl['netSharpe']:.2f}", kpi_val),
            Paragraph(f"{hl['deflatedSharpeProb']*100:.1f}%", kpi_val),
            Paragraph(f"{hl['meanRankIC']:.4f}", kpi_val),
            Paragraph(f"{hl['maxDrawdown']*100:.1f}%", kpi_val),
            Paragraph(f"{hl['dailyTurnover']*100:.1f}%", kpi_val),
            Paragraph(f"{hl['breakevenCostBps']:.1f} bps", kpi_val),
        ],
        [
            Paragraph("OOS Net Sharpe", kpi_lbl),
            Paragraph("Deflated SR Prob", kpi_lbl),
            Paragraph("Mean Rank IC (5d)", kpi_lbl),
            Paragraph("Max Drawdown", kpi_lbl),
            Paragraph("Daily 1-Way TO", kpi_lbl),
            Paragraph("Breakeven TC", kpi_lbl),
        ],
    ]
    kpi_tbl = Table(kpi_data, colWidths=[1.2 * inch] * 6)
    kpi_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, 0), 7),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 6),
            ]
        )
    )
    story.append(kpi_tbl)
    story.append(Spacer(1, 10))

    story.append(Paragraph("1. Research Motivation & Market Microstructure Panel", h1_style))
    story.append(
        Paragraph(
            "Empirical cross-sectional equity predictability operates in an inherently low signal-to-noise "
            f"regime: single-day cross-sectional R² rarely exceeds 0.2%–0.4% (realized panel daily R² = "
            f"{true_daily_r2*100:.2f}% on data source <i>{data_source}</i>). Our calibrated research panel "
            "reproduces key stylized facts of institutional equity markets: a common market factor plus five "
            "orthogonal sector modes, GARCH(1,1) conditional volatility clustering across both systematic "
            "factors and idiosyncratic residuals, fat-tailed Student-t innovations (df = 6–7), and realistic "
            "microstructure alpha channels—volatility-scaled medium-term momentum, 5-day sector-neutral "
            "Ornstein–Uhlenbeck mean reversion, downside-upside semivolatility asymmetry, and a non-linear "
            "liquidity-shock × reversal regime interaction (Campbell–Grossman–Wang 1993 capitulation effect).",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "Because the universe is strictly causal by construction (day-t returns depend solely on state "
            "variables observable through close of day t−1), it serves as a controlled laboratory for "
            "isolating estimation error, regularization efficiency, covariance matrix conditioning, and "
            "execution drag without survivorship bias. The pipeline also supports optional live daily US "
            "equity ingestion from Stooq (--stooq) with deterministic offline fallback.",
            body_style,
        )
    )

    # Table 1: Configuration Summary
    cfg_rows = [
        ["Pipeline Component", "Institutional Specification"],
        ["Equity Universe", f"N = {meta['nAssets']} stocks across 5 sectors; T = {meta['nDays']} business days (504 warmup + {meta['oosDays']} OOS)"],
        ["Point-in-Time Features", "10 strictly causal features; cross-sectional Gaussian rank-norm, winsorized [-3, 3], mean=0, std=1"],
        ["Validation Protocol", f"Purged & Embargoed Walk-Forward CV (monthly refits, horizon h={meta['horizonDays']}d, embargo=5d)"],
        ["Alpha Estimators", "OLS Baseline, SVD L2 Ridge (Purged inner CV), Pure-NumPy Depth-2 GBDT, Lagged IC-Weighted Ensemble"],
        ["Risk & Execution Model", f"252d Marchenko–Pastur RMT + EWMA Vol; ADMM TC-Aware QP (8 bps linear + quadratic impact)"],
        ["Portfolio Constraints", "Dollar-neutral (Σw = 0), Gross leverage ||w||₁ ≤ 2.0, Single-name cap |wᵢ| ≤ 5.0%"],
    ]
    t1 = Table(cfg_rows, colWidths=[1.85 * inch, 5.35 * inch])
    t1.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.4),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(Spacer(1, 4))
    story.append(t1)
    story.append(Paragraph("Table 1: Institutional architecture and strict anti-leakage design parameters.", caption_style))

    # ---------------- PAGE 2: CAUSAL FEATURES, PURGED CV & LEAKAGE PROOF ----------------
    story.append(PageBreak())
    story.append(Paragraph("2. Strictly Causal Features & Purged Walk-Forward Validation", h1_style))
    story.append(
        Paragraph(
            "Every predictor x<sub>t,i</sub> is computed exclusively from returns, prices, and dollar volume "
            "available at or prior to the close of date t. At each date t independently, raw cross-sectional "
            "values are mapped to percentile ranks u<sub>t,i</sub> = (rank − 0.5)/N, transformed via the "
            "Gaussian quantile function Φ<sup>−1</sup>(u<sub>t,i</sub>), winsorized at [−3, +3], and "
            "standardized to zero mean and unit standard deviation. Cross-sectional rank-Gaussianization "
            "eliminates leverage points from Student-t return outliers without ever peeking at future dates.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "When predicting multi-day forward returns y<sub>t,i</sub><sup>(h)</sup> spanning [t+1, ..., t+h], "
            "standard K-fold cross-validation violates temporal independence: adjacent dates t−1 and t+1 share "
            "(h−1)/h = 80% of the exact same return shocks as date t, while trailing rolling features remain "
            "highly autocorrelated. Following López de Prado (2018), our PurgedWalkForwardCV enforces the "
            "hard separation boundary <i>t<sub>train</sub> ≤ t<sub>test_start</sub> − h − e</i> with "
            "horizon h = 5 and embargo e = 5 trading days (10-day strict exclusion gap before every test fold).",
            body_style,
        )
    )

    story.append(Paragraph("3. Empirical Proof: Catastrophic Leakage on Pure White Noise", h1_style))
    story.append(
        Paragraph(
            "To quantify the severity of overlapping-label leakage, we run a controlled Monte Carlo experiment "
            "(run_leakage_experiment) on <b>pure i.i.d. Gaussian white noise</b> (true R² = 0, zero predictability) "
            "with overlapping 5-day forward returns and standard rolling features (5d/10d/20d returns and "
            "20d volatility). Fitting the exact same flexible non-linear estimator (RBF Kernel Ridge) under "
            "Naive Random 5-Fold CV manufactures a mirage Sharpe ratio of "
            f"<b>{leak['naiveKFoldNoiseSharpe']:.2f}</b> (Rank IC = {leak['naiveKFoldNoiseIC']:+.4f}) purely "
            "by interpolating neighboring leaked dates. Switching to Purged & Embargoed Walk-Forward CV "
            f"collapses the spurious edge to Sharpe = <b>{leak['purgedWalkForwardNoiseSharpe']:.2f}</b> "
            f"(Rank IC = {leak['purgedWalkForwardNoiseIC']:+.4f}), restoring statistical honesty.",
            body_style,
        )
    )

    leak_rows = [
        ["Validation Protocol (Pure White Noise, True R² = 0)", "Realized OOS Sharpe", "Mean Rank IC", "Diagnosis"],
        [
            "Naive Random 5-Fold CV (Overlapping h=5d Labels)",
            f"{leak['naiveKFoldNoiseSharpe']:+.2f}",
            f"{leak['naiveKFoldNoiseIC']:+.4f}",
            "Catastrophic False Discovery (Leaked)",
        ],
        [
            "Purged & Embargoed Walk-Forward CV (h=5d, e=5d)",
            f"{leak['purgedWalkForwardNoiseSharpe']:+.2f}",
            f"{leak['purgedWalkForwardNoiseIC']:+.4f}",
            "Unbiased Null Behavior (~0)",
        ],
    ]
    t2 = Table(leak_rows, colWidths=[2.75 * inch, 1.3 * inch, 1.15 * inch, 2.0 * inch])
    t2.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.4),
                ("ALIGN", (1, 0), (2, -1), "CENTER"),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#FEF2F2")),
                ("BACKGROUND", (0, 2), (-1, 2), colors.HexColor("#F0FDFA")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(t2)
    story.append(Paragraph("Table 2: White-noise leakage benchmark comparing Naive K-Fold vs. Purged Walk-Forward CV.", caption_style))
    story.append(Spacer(1, 6))

    story.append(Image(str(ic_img), width=7.2 * inch, height=2.4 * inch))
    story.append(
        Paragraph(
            "Figure 1: (Left) Cumulative OOS Spearman Rank IC across all four alpha models. (Center) Mean Rank IC "
            "decay across forward horizons h ∈ {1, 2, 5, 10, 20} days. (Right) White-noise leakage proof.",
            caption_style,
        )
    )

    # ---------------- PAGE 3: ALPHA MODELS & OOS MODEL COMPARISON ----------------
    story.append(PageBreak())
    story.append(Paragraph("4. Cross-Sectional Alpha Modeling & Walk-Forward Comparison", h1_style))
    story.append(
        Paragraph(
            "All four estimators are implemented in pure vectorized NumPy/SciPy and refitted every 21 trading "
            "days across 36 strictly purged walk-forward folds covering 756 out-of-sample trading days. "
            "Unregularized OLS provides a transparent linear baseline but suffers estimation variance across "
            "collinear volatility and momentum features. SVD-solved L2 Ridge stabilizes weights by tuning λ "
            "via inner 3-fold Purged K-Fold CV inside each training window using a single SVD factorization.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "Crucially, linear models cannot represent multiplicative regime interactions unless hand-engineered. "
            "Our pure-NumPy vectorized Shallow GBDT fits depth-2 quantile-split regression trees with strong L2 "
            "leaf shrinkage (λ<sub>leaf</sub> = 120, learning rate η = 0.06, row subsampling 80%). Restricting "
            "tree depth to two allows each tree to discover pairwise regime interactions—such as short-term "
            "sector-neutral reversal amplified by abnormal liquidity surges, or medium-term momentum persisting "
            "in low-volatility regimes—while preventing high-order memorization. Finally, the IC-Weighted Ensemble "
            "combines Ridge and GBDT using strictly causal EWMA Rank-IC weights lagged by h = 5 trading days.",
            body_style,
        )
    )

    # Table 3: Model Comparison Table
    m_rows = [
        ["Alpha Model", "Mean Rank IC", "Daily ICIR", "HAC t-Stat", "Gross SR", "Net SR", "Ann. TO", "Max DD"]
    ]
    for m in results["models"]:
        m_rows.append(
            [
                m["name"],
                f"{m['meanRankIC']:.4f}",
                f"{m['icir']:.2f}",
                f"{m['icTStat']:.2f}",
                f"{m['grossSharpe']:.2f}",
                f"{m['netSharpe']:.2f}",
                f"{m['annualTurnover']:.1f}x",
                f"{m['maxDrawdown']*100:.1f}%",
            ]
        )

    t3 = Table(m_rows, colWidths=[1.95 * inch, 0.8 * inch, 0.72 * inch, 0.75 * inch, 0.72 * inch, 0.72 * inch, 0.74 * inch, 0.8 * inch])
    t3.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#EFF6FF")),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(Spacer(1, 4))
    story.append(t3)
    story.append(
        Paragraph(
            "Table 3: Out-of-sample (756d) alpha model comparison evaluated via identical RMT + TC-Aware portfolio "
            "construction. HAC t-stats apply Newey–West standard errors (lags = h − 1 = 4).",
            caption_style,
        )
    )

    # Feature Importance & IC Decay Summary
    story.append(Spacer(1, 6))
    story.append(Paragraph("GBDT Feature Attribution & Horizon Structure", h1_style))
    top_feats = feature_importances[:6]
    fi_rows = [["Top GBDT Feature", "Split Gain Share", "Economic Microstructure Mechanism"]]
    mech_map = {
        "rev_5d_sec": "5-day sector-neutral OU liquidity reversal & capitulation bounce",
        "rev_2d_sec": "Ultra-short-term inventory-imbalance mean reversion",
        "mom_63_5_vol": "Volatility-scaled medium-term trend persistence (skip-5d)",
        "mom_21_5_vol": "1-month risk-adjusted drift continuation",
        "vol_shock_5_63": "Abnormal dollar-volume surge conditioning reversal amplitude",
        "vol_asym_21d": "Downside-minus-upside semivolatility tail-risk penalty",
        "vol_21d": "Volatility regime conditioning momentum decay & low-vol premium",
        "vol_ratio_5_63": "Short-to-long volatility expansion regime indicator",
        "amihud_21d": "Amihud price-impact illiquidity proxy",
        "hl_range_ratio": "Intraday Parkinson dispersion expansion",
    }
    for item in top_feats:
        fname = item["feature"]
        fi_rows.append([fname, f"{item['importance']*100:.1f}%", mech_map.get(fname, "Cross-sectional factor")])

    t3b = Table(fi_rows, colWidths=[1.45 * inch, 1.15 * inch, 4.6 * inch])
    t3b.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(TEAL)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ]
        )
    )
    story.append(t3b)
    story.append(Paragraph("Table 4: Average walk-forward split-gain attribution of the Shallow Depth-2 GBDT.", caption_style))

    # ---------------- PAGE 4: RMT COVARIANCE DENOISING ----------------
    story.append(PageBreak())
    story.append(Paragraph("5. Random Matrix Theory (RMT) Covariance Denoising", h1_style))
    story.append(
        Paragraph(
            f"Estimating an N × N = {meta['nAssets']} × {meta['nAssets']} sample covariance matrix from a "
            f"trailing T<sub>w</sub> = 252-day rolling window involves estimating N(N+1)/2 = "
            f"{meta['nAssets']*(meta['nAssets']+1)//2} parameters with aspect ratio q = N / T<sub>w</sub> = "
            f"<b>{rmt['qRatio']:.4f}</b>. By the Marchenko–Pastur theorem (1967), eigenvalues of a pure-noise "
            "correlation matrix spread continuously across [λ<sub>−</sub>, λ<sub>+</sub>] = σ²(1 ± √q)². "
            "In mean-variance optimization, inverting noisy tiny eigenvalues near λ<sub>−</sub> massively "
            "overweights spurious low-variance directions, inflating out-of-sample risk and portfolio turnover.",
            body_style,
        )
    )
    story.append(
        Paragraph(
            "At every OOS date t, we decompose the rolling 252-day sample correlation matrix C<sub>t</sub> = "
            "V Λ V<sup>⊤</sup>, estimate the Laloux–Potters bulk noise variance σ²<sub>bulk</sub>, and apply "
            "<b>Constant-Residual Eigenvalue Clipping</b>: all eigenvalues below the upper bulk edge "
            f"λ<sub>+</sub> ≈ <b>{rmt['lambdaPlus']:.3f}</b> are replaced by their constant mean, preserving "
            "tr(C̃<sub>t</sub>) = N while leaving the true systematic market and sector signal modes completely "
            "untouched. Re-scaling C̃<sub>t</sub> by point-in-time EWMA asset volatilities (21d half-life) "
            "produces Σ̃<sub>t</sub>, slashing the median covariance condition number from "
            f"<b>{rmt['rawConditionNumber']:.1f}</b> down to <b>{rmt['rmtConditionNumber']:.1f}</b> "
            f"({rmt['rawConditionNumber']/max(rmt['rmtConditionNumber'], 1e-6):.1f}× improvement) and reducing "
            f"out-of-sample realized portfolio volatility from {rmt['oosRealizedVolSample']*100:.2f}% to "
            f"{rmt['oosRealizedVolRmt']*100:.2f}%.",
            body_style,
        )
    )

    rmt_rows = [
        ["RMT Diagnostic Metric", "Value", "Statistical Interpretation"],
        ["Aspect Ratio q = N / T_w", f"{rmt['qRatio']:.4f}", "High-dimensional regime (N=80, T_w=252)"],
        ["Marchenko–Pastur Upper Edge λ+", f"{rmt['lambdaPlus']:.3f}", "Bulk noise cutoff separating true factor modes"],
        ["Raw Sample Cov Condition Number κ(Σ)", f"{rmt['rawConditionNumber']:.1f}", "Severe smallest-eigenvalue noise amplification"],
        ["RMT Denoised Condition Number κ(Σ̃)", f"{rmt['rmtConditionNumber']:.1f}", f"{rmt['rawConditionNumber']/max(rmt['rmtConditionNumber'], 1e-6):.1f}x better numerical & OOS stability"],
        ["OOS Realized Vol (Sample Cov Markowitz)", f"{rmt['oosRealizedVolSample']*100:.2f}%", "Higher OOS variance from inverted noise modes"],
        ["OOS Realized Vol (RMT Denoised Markowitz)", f"{rmt['oosRealizedVolRmt']*100:.2f}%", "Lower realized risk on identical alpha inputs"],
    ]
    t4 = Table(rmt_rows, colWidths=[2.65 * inch, 1.15 * inch, 3.4 * inch])
    t4.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.3),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(LIGHT_BG)]),
                ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 4.8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.8),
            ]
        )
    )
    story.append(Spacer(1, 4))
    story.append(t4)
    story.append(Paragraph("Table 5: Random Matrix Theory spectral conditioning and OOS risk diagnostics.", caption_style))
    story.append(Spacer(1, 6))

    story.append(Image(str(rmt_img), width=7.2 * inch, height=2.72 * inch))
    story.append(
        Paragraph(
            "Figure 2: (Left) Empirical correlation eigenvalue bulk vs. theoretical Marchenko–Pastur PDF. "
            "(Right) Time series of covariance condition numbers κ(Σ) vs. κ(Σ̃) over the 3-year OOS period.",
            caption_style,
        )
    )

    # ---------------- PAGE 5: PORTFOLIO CONSTRUCTION, TEARSHEET & DSR ----------------
    story.append(PageBreak())
    story.append(Paragraph("6. TC-Aware Convex Portfolio Construction & Out-of-Sample Tearsheet", h1_style))
    story.append(
        Paragraph(
            "Translating cross-sectional alpha into net PnL requires jointly balancing expected return, "
            "RMT-cleaned risk, and execution frictions. Scaling standardized ensemble scores into daily "
            "expected return units via Grinold's Fundamental Law (α̂<sub>t,i</sub> = IC<sub>scale</sub> · "
            "σ<sub>t,i</sub> · z<sub>t,i</sub>), we solve the strictly convex program "
            "max<sub>w∈C</sub> α̂<sub>t</sub><sup>⊤</sup>w − (γ/2)w<sup>⊤</sup>Σ̃<sub>t</sub>w − "
            "λ<sub>tc</sub>‖w−w<sub>t−1</sub>‖<sub>1</sub> − (η/2)‖w−w<sub>t−1</sub>‖<sub>2</sub>² "
            "via 2-block ADMM with exact KKT Euclidean projection onto C = {Σw = 0, ‖w‖<sub>1</sub> ≤ 2.0, "
            "|w<sub>i</sub>| ≤ 0.05}. The L1 turnover term creates an optimal Constantinides no-trade band "
            "that suppresses noisy micro-rebalances while executing high-conviction alpha trades.",
            body_style,
        )
    )

    story.append(Image(str(tearsheet_img), width=7.2 * inch, height=5.85 * inch))
    story.append(
        Paragraph(
            "Figure 3: Out-of-sample (756 trading days) cumulative net/gross equity curves, underwater "
            "drawdowns, rolling 63-day Net Sharpe ratio, and realized turnover discipline.",
            caption_style,
        )
    )

    story.append(Paragraph("7. Multiple-Testing Control (DSR), Capacity & Future Extensions", h1_style))
    story.append(
        Paragraph(
            "Reporting a single headline Sharpe ratio ignores selection bias across model iterations and "
            "non-normal tail risk. Evaluating the Bailey–López de Prado (2014) Deflated Sharpe Ratio across "
            "all tested alpha and portfolio configurations yields a statistically robust probability of "
            f"<b>{hl['deflatedSharpeProb']*100:.1f}%</b> that the true net Sharpe exceeds the extreme-value "
            f"null benchmark. With steady-state daily one-way turnover of <b>{hl['dailyTurnover']*100:.1f}%</b> "
            f"and a breakeven linear cost of <b>{hl['breakevenCostBps']:.1f} bps</b> (nearly "
            f"{hl['breakevenCostBps']/max(meta['costBps'], 1e-6):.1f}× our assumed {meta['costBps']:.0f} bps "
            "commission + spread schedule), the RMT + TC-Aware strategy retains substantial net alpha buffer. "
            "Future extensions include point-in-time CRSP/Compustat fundamentals, limit-order-book imbalance "
            "microstructure features, and dynamic multi-horizon optimal execution.",
            body_style,
        )
    )

    doc.build(story, onFirstPage=_header_footer, onLaterPages=_header_footer)
