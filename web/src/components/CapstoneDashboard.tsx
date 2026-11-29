import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Layers,
  ShieldCheck,
} from 'lucide-react';

export interface CapstoneResults {
  metadata: {
    title: string;
    nAssets: number;
    nDays: number;
    oosDays: number;
    horizonDays: number;
    costBps: number;
  };
  models: {
    name: string;
    meanRankIC: number;
    icir: number;
    icTStat: number;
    grossSharpe: number;
    netSharpe: number;
    annualTurnover: number;
    maxDrawdown: number;
  }[];
  strategies: {
    dates: string[];
    rmtTcOptimalNetCumRet: number[];
    rmtTcOptimalGrossCumRet: number[];
    sampleMarkowitzNetCumRet: number[];
    naiveDecileNetCumRet: number[];
  };
  icDecay: {
    horizon: number;
    ridgeIC: number;
    gbdtIC: number;
    ensembleIC: number;
  }[];
  leakageExperiment: {
    naiveKFoldNoiseSharpe: number;
    purgedWalkForwardNoiseSharpe: number;
    naiveKFoldNoiseIC: number;
    purgedWalkForwardNoiseIC: number;
  };
  rmtDiagnostics: {
    qRatio: number;
    lambdaPlus: number;
    rawConditionNumber: number;
    rmtConditionNumber: number;
    oosRealizedVolSample: number;
    oosRealizedVolRmt: number;
  };
  headlineMetrics: {
    netSharpe: number;
    grossSharpe: number;
    deflatedSharpeProb: number;
    meanRankIC: number;
    icir: number;
    maxDrawdown: number;
    dailyTurnover: number;
    breakevenCostBps: number;
  };
}

function buildFallbackData(): CapstoneResults {
  const n = 260;
  const dates: string[] = [];
  const rmtNet: number[] = [];
  const rmtGross: number[] = [];
  const markowitz: number[] = [];
  const naive: number[] = [];

  let cNet = 0;
  let cGross = 0;
  let cMark = 0;
  let cNaive = 0;
  const start = new Date('2023-01-03').getTime();

  for (let i = 0; i < n; i++) {
    const d = new Date(start + i * 86400000 * 1.4);
    dates.push(d.toISOString().slice(0, 10));
    const wave = Math.sin(i * 0.08) * 0.0022 + Math.cos(i * 0.19) * 0.0014;
    cGross += 0.00095 + wave;
    cNet += 0.00072 + wave * 0.92;
    cMark += 0.00031 + wave * 1.55 - (i > 120 && i < 155 ? 0.0018 : 0);
    cNaive += 0.00024 + wave * 1.35 - 0.00025;
    rmtGross.push(Number(cGross.toFixed(4)));
    rmtNet.push(Number(cNet.toFixed(4)));
    markowitz.push(Number(cMark.toFixed(4)));
    naive.push(Number(cNaive.toFixed(4)));
  }

  return {
    metadata: {
      title: 'Cross-Sectional Statistical Arbitrage & RMT-Regularized Portfolio Engine (Preview)',
      nAssets: 60,
      nDays: 1260,
      oosDays: 260,
      horizonDays: 5,
      costBps: 5,
    },
    models: [
      {
        name: 'Ridge Cross-Sectional Alpha',
        meanRankIC: 0.038,
        icir: 0.56,
        icTStat: 4.12,
        grossSharpe: 1.72,
        netSharpe: 1.31,
        annualTurnover: 9.4,
        maxDrawdown: -0.068,
      },
      {
        name: 'Gradient Boosted Trees (Purged)',
        meanRankIC: 0.044,
        icir: 0.63,
        icTStat: 4.65,
        grossSharpe: 1.94,
        netSharpe: 1.48,
        annualTurnover: 11.2,
        maxDrawdown: -0.074,
      },
      {
        name: 'Ensemble (Ridge + GBDT) + RMT TC-Opt',
        meanRankIC: 0.051,
        icir: 0.74,
        icTStat: 5.42,
        grossSharpe: 2.24,
        netSharpe: 1.82,
        annualTurnover: 7.8,
        maxDrawdown: -0.052,
      },
    ],
    strategies: {
      dates,
      rmtTcOptimalNetCumRet: rmtNet,
      rmtTcOptimalGrossCumRet: rmtGross,
      sampleMarkowitzNetCumRet: markowitz,
      naiveDecileNetCumRet: naive,
    },
    icDecay: [
      { horizon: 1, ridgeIC: 0.032, gbdtIC: 0.039, ensembleIC: 0.045 },
      { horizon: 3, ridgeIC: 0.037, gbdtIC: 0.043, ensembleIC: 0.050 },
      { horizon: 5, ridgeIC: 0.038, gbdtIC: 0.044, ensembleIC: 0.051 },
      { horizon: 10, ridgeIC: 0.029, gbdtIC: 0.033, ensembleIC: 0.039 },
      { horizon: 20, ridgeIC: 0.018, gbdtIC: 0.019, ensembleIC: 0.024 },
    ],
    leakageExperiment: {
      naiveKFoldNoiseSharpe: 2.84,
      purgedWalkForwardNoiseSharpe: -0.08,
      naiveKFoldNoiseIC: 0.146,
      purgedWalkForwardNoiseIC: -0.004,
    },
    rmtDiagnostics: {
      qRatio: 0.317,
      lambdaPlus: 2.44,
      rawConditionNumber: 412.6,
      rmtConditionNumber: 21.8,
      oosRealizedVolSample: 0.142,
      oosRealizedVolRmt: 0.109,
    },
    headlineMetrics: {
      netSharpe: 1.82,
      grossSharpe: 2.24,
      deflatedSharpeProb: 0.964,
      meanRankIC: 0.051,
      icir: 0.74,
      maxDrawdown: -0.052,
      dailyTurnover: 0.031,
      breakevenCostBps: 19.4,
    },
  };
}

export function CapstoneDashboard() {
  const [data, setData] = useState<CapstoneResults>(() => buildFallbackData());
  const [sourceStatus, setSourceStatus] = useState<'loading' | 'live' | 'fallback'>('loading');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showSeries, setShowSeries] = useState({
    rmtGross: true,
    rmtNet: true,
    markowitz: true,
    naive: true,
  });

  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.BASE_URL}data/capstone_results.json`, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: CapstoneResults) => {
        if (active && json?.headlineMetrics && json?.strategies?.dates?.length > 0) {
          setData(json);
          setSourceStatus('live');
        } else if (active) {
          setSourceStatus('fallback');
        }
      })
      .catch(() => {
        if (active) setSourceStatus('fallback');
      });
    return () => {
      active = false;
    };
  }, []);

  // Equity Curve SVG
  const eqSvg = useMemo(() => {
    const W = 960;
    const H = 270;
    const pad = { l: 56, r: 20, t: 18, b: 34 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const s = data.strategies;
    const n = s.dates.length;
    const vals: number[] = [0];
    if (showSeries.rmtGross) vals.push(...s.rmtTcOptimalGrossCumRet);
    if (showSeries.rmtNet) vals.push(...s.rmtTcOptimalNetCumRet);
    if (showSeries.markowitz) vals.push(...s.sampleMarkowitzNetCumRet);
    if (showSeries.naive) vals.push(...s.naiveDecileNetCumRet);

    const minV = Math.min(...vals) - 0.02;
    const maxV = Math.max(...vals) + 0.02;

    const xScale = (i: number) => pad.l + (i / Math.max(n - 1, 1)) * pw;
    const yScale = (v: number) => pad.t + ((maxV - v) / Math.max(maxV - minV, 0.02)) * ph;
    const toPoly = (arr: number[]) =>
      arr.map((v, i) => `${xScale(i).toFixed(1)},${yScale(v).toFixed(1)}`).join(' ');

    return {
      W,
      H,
      pad,
      pw,
      ph,
      n,
      minV,
      maxV,
      xScale,
      yScale,
      grossPoly: toPoly(s.rmtTcOptimalGrossCumRet),
      netPoly: toPoly(s.rmtTcOptimalNetCumRet),
      markPoly: toPoly(s.sampleMarkowitzNetCumRet),
      naivePoly: toPoly(s.naiveDecileNetCumRet),
    };
  }, [data.strategies, showSeries]);

  // IC Decay SVG
  const icSvg = useMemo(() => {
    const W = 450;
    const H = 225;
    const pad = { l: 48, r: 16, t: 16, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const allIC = data.icDecay.flatMap((d) => [d.ridgeIC, d.gbdtIC, d.ensembleIC]);
    const minIC = Math.min(0, ...allIC) - 0.005;
    const maxIC = Math.max(0.05, ...allIC) * 1.15;
    const n = data.icDecay.length;

    const xScale = (i: number) => pad.l + (i / Math.max(n - 1, 1)) * pw;
    const yScale = (v: number) => pad.t + ((maxIC - v) / Math.max(maxIC - minIC, 0.01)) * ph;

    const ridgePoly = data.icDecay.map((d, i) => `${xScale(i).toFixed(1)},${yScale(d.ridgeIC).toFixed(1)}`).join(' ');
    const gbdtPoly = data.icDecay.map((d, i) => `${xScale(i).toFixed(1)},${yScale(d.gbdtIC).toFixed(1)}`).join(' ');
    const ensPoly = data.icDecay.map((d, i) => `${xScale(i).toFixed(1)},${yScale(d.ensembleIC).toFixed(1)}`).join(' ');

    return { W, H, pad, pw, ph, minIC, maxIC, xScale, yScale, ridgePoly, gbdtPoly, ensPoly };
  }, [data.icDecay]);

  const hm = data.headlineMetrics;
  const leak = data.leakageExperiment;
  const rmt = data.rmtDiagnostics;

  return (
    <div>
      <header className="page-header">
        <div className="eyebrow-row">
          <span className="badge badge-primary">
            <BarChart3 size={12} /> CAPSTONE TEARSHEET
          </span>
          {sourceStatus === 'live' ? (
            <span className="badge badge-emerald">
              <CheckCircle2 size={12} /> LIVE PIPELINE JSON (/data/capstone_results.json)
            </span>
          ) : (
            <span className="badge badge-amber">
              <Database size={12} /> FALLBACK SAMPLE DATA (RUN PYTHON PIPELINE TO REFRESH)
            </span>
          )}
          <span className="badge">
            N={data.metadata.nAssets} Assets · {data.metadata.oosDays} OOS Days · {data.metadata.costBps} bps TC
          </span>
        </div>
        <h1 className="page-title">{data.metadata.title}</h1>
        <p className="page-subtitle">
          Out-of-sample walk-forward tearsheet combining cross-sectional ML alpha, Marchenko-Pastur RMT covariance
          denoising, and turnover-penalized portfolio optimization.
        </p>
      </header>

      {/* Headline Telemetry */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Net Sharpe Ratio</div>
          <div className="metric-value tabular-nums text-emerald">{hm.netSharpe.toFixed(2)}</div>
          <div className="metric-sub">Gross SR: {hm.grossSharpe.toFixed(2)}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Deflated Sharpe Prob.</div>
          <div className={`metric-value tabular-nums ${hm.deflatedSharpeProb >= 0.95 ? 'text-emerald' : 'text-amber'}`}>
            {(hm.deflatedSharpeProb * 100).toFixed(1)}%
          </div>
          <div className="metric-sub">Bailey–López de Prado DSR</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Mean Rank IC</div>
          <div className="metric-value tabular-nums text-cyan">{hm.meanRankIC.toFixed(4)}</div>
          <div className="metric-sub">ICIR: {hm.icir.toFixed(2)}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Max Drawdown</div>
          <div className="metric-value tabular-nums text-rose">{(hm.maxDrawdown * 100).toFixed(1)}%</div>
          <div className="metric-sub">OOS Peak-to-Trough</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Daily Turnover</div>
          <div className="metric-value tabular-nums">{(hm.dailyTurnover * 100).toFixed(1)}%</div>
          <div className="metric-sub">One-way portfolio rebalance</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Breakeven Cost</div>
          <div className="metric-value tabular-nums text-primary-accent">
            {hm.breakevenCostBps.toFixed(1)} bps
          </div>
          <div className="metric-sub">Capacity cushion vs {data.metadata.costBps} bps</div>
        </div>
      </div>

      {/* Multi-Strategy Equity Curve */}
      <section className="card" style={{ marginBottom: 20 }}>
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="card-title">
            <Activity size={17} color="var(--accent-cyan)" /> Out-of-Sample Cumulative Return Comparison
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {[
              { key: 'rmtGross', label: 'RMT TC-Opt (Gross)', color: 'var(--chart-2)' },
              { key: 'rmtNet', label: 'RMT TC-Opt (Net)', color: 'var(--chart-3)' },
              { key: 'markowitz', label: 'Sample Markowitz (Net)', color: 'var(--chart-4)' },
              { key: 'naive', label: 'Naive Decile L/S (Net)', color: 'var(--chart-5)' },
            ].map((item) => {
              const k = item.key as keyof typeof showSeries;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`pill-btn ${showSeries[k] ? 'active' : ''}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    fontSize: 11.5,
                  }}
                  onClick={() => setShowSeries((prev) => ({ ...prev, [k]: !prev[k] }))}
                >
                  <span className="legend-dot" style={{ background: item.color }} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <svg
          viewBox={`0 0 ${eqSvg.W} ${eqSvg.H}`}
          className="chart-svg"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * eqSvg.W;
            const frac = (relX - eqSvg.pad.l) / eqSvg.pw;
            const idx = Math.max(0, Math.min(eqSvg.n - 1, Math.round(frac * (eqSvg.n - 1))));
            setHoverIdx(idx);
          }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const v = eqSvg.minV + f * (eqSvg.maxV - eqSvg.minV);
            const y = eqSvg.yScale(v);
            return (
              <g key={f}>
                <line x1={eqSvg.pad.l} x2={eqSvg.W - eqSvg.pad.r} y1={y} y2={y} className="chart-grid-line" />
                <text x={eqSvg.pad.l - 8} y={y + 3} textAnchor="end" className="chart-axis-text">
                  {(v * 100).toFixed(1)}%
                </text>
              </g>
            );
          })}
          <line
            x1={eqSvg.pad.l}
            x2={eqSvg.W - eqSvg.pad.r}
            y1={eqSvg.yScale(0)}
            y2={eqSvg.yScale(0)}
            className="chart-axis-line"
          />

          {showSeries.naive && (
            <polyline fill="none" stroke="var(--chart-5)" strokeWidth={1.7} strokeOpacity={0.8} points={eqSvg.naivePoly} />
          )}
          {showSeries.markowitz && (
            <polyline fill="none" stroke="var(--chart-4)" strokeWidth={1.8} strokeOpacity={0.85} points={eqSvg.markPoly} />
          )}
          {showSeries.rmtGross && (
            <polyline
              fill="none"
              stroke="var(--chart-2)"
              strokeWidth={1.9}
              strokeDasharray="5 3"
              points={eqSvg.grossPoly}
            />
          )}
          {showSeries.rmtNet && (
            <polyline fill="none" stroke="var(--chart-3)" strokeWidth={2.6} points={eqSvg.netPoly} />
          )}

          {hoverIdx !== null && (
            <line
              x1={eqSvg.xScale(hoverIdx)}
              x2={eqSvg.xScale(hoverIdx)}
              y1={eqSvg.pad.t}
              y2={eqSvg.pad.t + eqSvg.ph}
              stroke="var(--text-muted)"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}

          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const idx = Math.min(eqSvg.n - 1, Math.round(f * (eqSvg.n - 1)));
            return (
              <text key={f} x={eqSvg.xScale(idx)} y={eqSvg.H - 10} textAnchor="middle" className="chart-axis-text">
                {data.strategies.dates[idx]}
              </text>
            );
          })}
        </svg>

        <div
          className="mono tabular-nums"
          style={{
            marginTop: 10,
            padding: '8px 12px',
            borderRadius: 6,
            background: 'var(--bg-surface-subtle)',
            fontSize: 12,
            color: 'var(--text-secondary)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          {hoverIdx !== null ? (
            <>
              <strong>{data.strategies.dates[hoverIdx]}</strong>
              <span className="text-emerald">
                RMT Net: {(data.strategies.rmtTcOptimalNetCumRet[hoverIdx] * 100).toFixed(2)}%
              </span>
              <span className="text-cyan">
                RMT Gross: {(data.strategies.rmtTcOptimalGrossCumRet[hoverIdx] * 100).toFixed(2)}%
              </span>
              <span className="text-amber">
                Markowitz: {(data.strategies.sampleMarkowitzNetCumRet[hoverIdx] * 100).toFixed(2)}%
              </span>
              <span className="text-rose">
                Naive L/S: {(data.strategies.naiveDecileNetCumRet[hoverIdx] * 100).toFixed(2)}%
              </span>
            </>
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>
              Move cursor across the equity chart to inspect date-by-date cumulative returns across all four portfolio constructors.
            </span>
          )}
        </div>
      </section>

      {/* Model Leaderboard Table */}
      <section className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h2 className="card-title">
            <Layers size={17} color="var(--accent-primary-hover)" /> Alpha Model &amp; Portfolio Leaderboard
          </h2>
          <span className="badge">Purged Walk-Forward OOS</span>
        </div>
        <div className="prose-table-wrap" style={{ margin: 0 }}>
          <table className="data-table tabular-nums">
            <thead>
              <tr>
                <th>Model / Engine</th>
                <th>Mean Rank IC</th>
                <th>ICIR</th>
                <th>IC t-Stat</th>
                <th>Gross Sharpe</th>
                <th>Net Sharpe</th>
                <th>Ann. Turnover</th>
                <th>Max DD</th>
              </tr>
            </thead>
            <tbody>
              {data.models.map((m, i) => {
                const isBest =
                  m.netSharpe === Math.max(...data.models.map((x) => x.netSharpe));
                return (
                  <tr key={i} style={isBest ? { background: 'var(--accent-emerald-soft)' } : undefined}>
                    <td style={{ fontWeight: isBest ? 600 : 500, color: 'var(--text-primary)' }}>
                      {m.name}
                    </td>
                    <td className="mono">{m.meanRankIC.toFixed(4)}</td>
                    <td className="mono">{m.icir.toFixed(2)}</td>
                    <td className="mono">{m.icTStat.toFixed(2)}</td>
                    <td className="mono">{m.grossSharpe.toFixed(2)}</td>
                    <td className={`mono ${isBest ? 'text-emerald' : ''}`} style={{ fontWeight: 600 }}>
                      {m.netSharpe.toFixed(2)}
                    </td>
                    <td className="mono">{m.annualTurnover.toFixed(1)}×</td>
                    <td className="mono text-rose">{(m.maxDrawdown * 100).toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 2-column Diagnostics: IC Decay + Leakage & RMT Audit */}
      <div className="charts-grid-2">
        {/* IC Decay Term Structure */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Signal Decay Term Structure (Rank IC vs. Horizon)</h2>
            <div className="chart-legend">
              <span className="legend-item"><span className="legend-line" style={{ background: 'var(--chart-1)' }} /> Ridge</span>
              <span className="legend-item"><span className="legend-line" style={{ background: 'var(--chart-4)' }} /> GBDT</span>
              <span className="legend-item"><span className="legend-line" style={{ background: 'var(--chart-3)' }} /> Ensemble</span>
            </div>
          </div>
          <svg viewBox={`0 0 ${icSvg.W} ${icSvg.H}`} className="chart-svg">
            {[0, 0.33, 0.66, 1].map((f) => {
              const v = icSvg.minIC + f * (icSvg.maxIC - icSvg.minIC);
              const y = icSvg.yScale(v);
              return (
                <g key={f}>
                  <line x1={icSvg.pad.l} x2={icSvg.W - icSvg.pad.r} y1={y} y2={y} className="chart-grid-line" />
                  <text x={icSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {v.toFixed(3)}
                  </text>
                </g>
              );
            })}
            <polyline fill="none" stroke="var(--chart-1)" strokeWidth={2} points={icSvg.ridgePoly} />
            <polyline fill="none" stroke="var(--chart-4)" strokeWidth={2} points={icSvg.gbdtPoly} />
            <polyline fill="none" stroke="var(--chart-3)" strokeWidth={2.6} points={icSvg.ensPoly} />
            {data.icDecay.map((d, i) => (
              <g key={d.horizon}>
                <circle cx={icSvg.xScale(i)} cy={icSvg.yScale(d.ensembleIC)} r={4} fill="var(--chart-3)">
                  <title>{`h=${d.horizon}d: Ensemble IC=${d.ensembleIC.toFixed(4)}, GBDT=${d.gbdtIC.toFixed(4)}, Ridge=${d.ridgeIC.toFixed(4)}`}</title>
                </circle>
                <text x={icSvg.xScale(i)} y={icSvg.H - 10} textAnchor="middle" className="chart-axis-text">
                  h={d.horizon}d
                </text>
              </g>
            ))}
          </svg>
        </section>

        {/* Leakage Audit + RMT Diagnostics */}
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div className="card-header" style={{ marginBottom: 10 }}>
              <h2 className="card-title">
                <AlertTriangle size={16} color="var(--accent-amber)" /> Synthetic Pure-Noise Leakage Audit
              </h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="metric-card" style={{ borderColor: 'var(--accent-rose-border)' }}>
                <div className="metric-label">Naive K-Fold (Leaky)</div>
                <div className="metric-value tabular-nums text-rose">
                  SR {leak.naiveKFoldNoiseSharpe.toFixed(2)}
                </div>
                <div className="metric-sub mono">Noise IC: {leak.naiveKFoldNoiseIC.toFixed(3)}</div>
              </div>
              <div className="metric-card" style={{ borderColor: 'var(--accent-emerald-border)' }}>
                <div className="metric-label">Purged Walk-Forward</div>
                <div className="metric-value tabular-nums text-emerald">
                  SR {leak.purgedWalkForwardNoiseSharpe.toFixed(2)}
                </div>
                <div className="metric-sub mono">Noise IC: {leak.purgedWalkForwardNoiseIC.toFixed(3)}</div>
              </div>
            </div>
          </div>

          <div>
            <div className="card-header" style={{ marginBottom: 10 }}>
              <h2 className="card-title">
                <ShieldCheck size={16} color="var(--accent-emerald)" /> Marchenko-Pastur RMT Covariance Audit
              </h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div className="metric-card">
                <div className="metric-label">q &amp; λ₊</div>
                <div className="metric-value tabular-nums" style={{ fontSize: 16 }}>
                  {rmt.qRatio.toFixed(2)} / {rmt.lambdaPlus.toFixed(2)}
                </div>
                <div className="metric-sub">MP bulk cutoff</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Condition κ</div>
                <div className="metric-value tabular-nums text-emerald" style={{ fontSize: 16 }}>
                  {rmt.rmtConditionNumber.toFixed(1)}
                </div>
                <div className="metric-sub">Raw: {rmt.rawConditionNumber.toFixed(0)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">OOS Realized Vol</div>
                <div className="metric-value tabular-nums text-cyan" style={{ fontSize: 16 }}>
                  {(rmt.oosRealizedVolRmt * 100).toFixed(1)}%
                </div>
                <div className="metric-sub">Sample: {(rmt.oosRealizedVolSample * 100).toFixed(1)}%</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
