import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createRng, normalPdf, randPoisson, randStudentT, randn } from '../utils/seededRandom';
import { autocorrelation, excessKurtosis, histogram, quantile, std } from '../utils/stats';

export function StylizedFactsSim() {
  const [nu, setNu] = useState(4.2);
  const [alpha, setAlpha] = useState(0.09);
  const [beta, setBeta] = useState(0.86);
  const [jumpLambda, setJumpLambda] = useState(0.015);
  const [horizon, setHorizon] = useState(1200);
  const [seed, setSeed] = useState(42);
  const [hoveredLag, setHoveredLag] = useState<number | null>(null);

  // Clamp GARCH stationarity: alpha + beta <= 0.985
  const effectiveBeta = Math.min(beta, Math.max(0, 0.985 - alpha));
  const persistence = alpha + effectiveBeta;

  const sim = useMemo(() => {
    const rng = createRng(seed);
    const targetDailyVol = 0.011; // ~17.5% annualized baseline
    const omega = targetDailyVol * targetDailyVol * Math.max(1 - persistence, 0.015);

    const returns: number[] = new Array(horizon);
    const condVols: number[] = new Array(horizon);
    let h = targetDailyVol * targetDailyVol;

    for (let t = 0; t < horizon; t++) {
      const sigma = Math.sqrt(Math.max(h, 1e-8));
      condVols[t] = sigma;
      const eps = randStudentT(rng, nu, true);
      const nJumps = randPoisson(rng, jumpLambda);
      let jumpTerm = 0;
      for (let j = 0; j < nJumps; j++) {
        jumpTerm += -0.014 + 0.032 * randn(rng);
      }
      const r = sigma * eps + jumpTerm;
      returns[t] = r;
      h = omega + alpha * r * r + effectiveBeta * h;
    }

    const rStd = std(returns, 1);
    const zScores = returns.map((r) => r / Math.max(rStd, 1e-9));
    const kurt = excessKurtosis(returns);
    const empVaR99 = -quantile(returns, 0.01);
    const gaussVaR99 = 2.3263 * rStd;
    const annVol = rStd * Math.sqrt(252);

    const hist = histogram(zScores, 44, -6.5, 6.5);
    const maxLag = 20;
    const acfRaw = autocorrelation(returns, maxLag);
    const absReturns = returns.map((r) => Math.abs(r));
    const acfAbs = autocorrelation(absReturns, maxLag);
    const avgAbsAcf1to5 =
      (acfAbs[1] + acfAbs[2] + acfAbs[3] + acfAbs[4] + acfAbs[5]) / 5;

    return {
      returns,
      condVols,
      rStd,
      annVol,
      kurt,
      empVaR99,
      gaussVaR99,
      hist,
      acfRaw,
      acfAbs,
      avgAbsAcf1to5,
      bartlettBand: 1.96 / Math.sqrt(horizon),
    };
  }, [nu, alpha, effectiveBeta, persistence, jumpLambda, horizon, seed]);

  // Chart 1: Return path SVG coordinates (downsample if > 600 points for crisp rendering)
  const pathPlot = useMemo(() => {
    const W = 920;
    const H = 200;
    const pad = { l: 48, r: 16, t: 14, b: 28 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const maxAbs = Math.max(
      0.04,
      ...sim.returns.map((r) => Math.abs(r)),
      ...sim.condVols.map((v) => 2.2 * v)
    );
    const yScale = (v: number) => pad.t + ph * (0.5 - v / (2 * maxAbs));
    const step = Math.max(1, Math.floor(sim.returns.length / 450));
    const pts: string[] = [];
    const upperEnv: string[] = [];
    const lowerEnv: string[] = [];

    for (let i = 0; i < sim.returns.length; i += step) {
      const x = pad.l + (i / (sim.returns.length - 1)) * pw;
      pts.push(`${x.toFixed(1)},${yScale(sim.returns[i]).toFixed(1)}`);
      upperEnv.push(`${x.toFixed(1)},${yScale(2 * sim.condVols[i]).toFixed(1)}`);
      lowerEnv.push(`${x.toFixed(1)},${yScale(-2 * sim.condVols[i]).toFixed(1)}`);
    }

    return {
      W,
      H,
      pad,
      pw,
      ph,
      maxAbs,
      yScale,
      returnPoly: pts.join(' '),
      upperPoly: upperEnv.join(' '),
      lowerPoly: lowerEnv.join(' '),
    };
  }, [sim.returns, sim.condVols]);

  // Chart 2: Log-density plot (log10 density vs z)
  const densityPlot = useMemo(() => {
    const W = 450;
    const H = 230;
    const pad = { l: 48, r: 16, t: 16, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const zMin = -6.5;
    const zMax = 6.5;
    const yLogMin = -4.2;
    const yLogMax = 0.0;

    const xScale = (z: number) => pad.l + ((z - zMin) / (zMax - zMin)) * pw;
    const yScale = (logP: number) => {
      const clamped = Math.max(yLogMin, Math.min(yLogMax, logP));
      return pad.t + ((yLogMax - clamped) / (yLogMax - yLogMin)) * ph;
    };

    const gaussPts: string[] = [];
    for (let i = 0; i <= 120; i++) {
      const z = zMin + (i / 120) * (zMax - zMin);
      const lp = Math.log10(Math.max(normalPdf(z), 1e-12));
      if (lp >= yLogMin - 0.5) {
        gaussPts.push(`${xScale(z).toFixed(1)},${yScale(lp).toFixed(1)}`);
      }
    }

    const bars = sim.hist.centers.map((c, idx) => {
      const d = sim.hist.densities[idx];
      if (d <= 0) return null;
      const lp = Math.log10(d);
      const x = xScale(c - sim.hist.binWidth * 0.44);
      const w = Math.max(2, (sim.hist.binWidth * 0.88 / (zMax - zMin)) * pw);
      const y = yScale(lp);
      const h = Math.max(1, pad.t + ph - y);
      return { x, y, w, h, z: c, density: d };
    });

    return { W, H, pad, pw, ph, xScale, yScale, gaussPoly: gaussPts.join(' '), bars };
  }, [sim.hist]);

  // Chart 3: ACF(r_t) vs ACF(|r_t|)
  const acfPlot = useMemo(() => {
    const W = 450;
    const H = 230;
    const pad = { l: 44, r: 16, t: 16, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const yMin = -0.15;
    const yMax = Math.max(0.45, ...sim.acfAbs.slice(1).map((v) => v + 0.06));
    const xScale = (lag: number) => pad.l + ((lag - 0.5) / 20) * pw;
    const yScale = (val: number) => {
      const clamped = Math.max(yMin, Math.min(yMax, val));
      return pad.t + ((yMax - clamped) / (yMax - yMin)) * ph;
    };

    return { W, H, pad, pw, ph, yMin, yMax, xScale, yScale };
  }, [sim.acfAbs]);

  return (
    <div>
      <div className="sim-controls-grid">
        <div className="control-group">
          <div className="control-label-row">
            <span>Student-t Tail Index (ν)</span>
            <span className="control-value tabular-nums">{nu.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={2.5}
            max={30}
            step={0.5}
            value={nu}
            onChange={(e) => setNu(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>GARCH Shock (α)</span>
            <span className="control-value tabular-nums">{alpha.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.25}
            step={0.01}
            value={alpha}
            onChange={(e) => setAlpha(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>GARCH Persistence (β)</span>
            <span className="control-value tabular-nums">{effectiveBeta.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.94}
            step={0.01}
            value={effectiveBeta}
            onChange={(e) => setBeta(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Merton Jump Intensity (λ)</span>
            <span className="control-value tabular-nums">{(jumpLambda * 252).toFixed(1)}/yr</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.06}
            step={0.005}
            value={jumpLambda}
            onChange={(e) => setJumpLambda(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Sample Horizon (T)</span>
            <span className="control-value tabular-nums">{horizon} d</span>
          </div>
          <input
            type="range"
            min={400}
            max={2500}
            step={100}
            value={horizon}
            onChange={(e) => setHorizon(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSeed((s) => s + 17)}
          >
            <RefreshCw size={14} /> Resample Path (Seed {seed})
          </button>
        </div>
      </div>

      {/* Telemetry */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Excess Kurtosis</div>
          <div className={`metric-value tabular-nums ${sim.kurt > 3 ? 'text-rose' : 'text-cyan'}`}>
            {sim.kurt.toFixed(2)}
          </div>
          <div className="metric-sub">Gaussian benchmark: 0.00</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Empirical 99% VaR</div>
          <div className="metric-value tabular-nums text-amber">
            {(sim.empVaR99 * 100).toFixed(2)}%
          </div>
          <div className="metric-sub">
            Gaussian VaR: {(sim.gaussVaR99 * 100).toFixed(2)}% ({(sim.empVaR99 / Math.max(sim.gaussVaR99, 1e-6)).toFixed(2)}x)
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Realized Ann. Vol</div>
          <div className="metric-value tabular-nums">{(sim.annVol * 100).toFixed(1)}%</div>
          <div className="metric-sub">α + β = {persistence.toFixed(3)}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Vol Clustering ACF(|r|)</div>
          <div className={`metric-value tabular-nums ${sim.avgAbsAcf1to5 > 0.1 ? 'text-emerald' : ''}`}>
            {sim.avgAbsAcf1to5.toFixed(3)}
          </div>
          <div className="metric-sub">Avg lags 1–5 (95% band ±{sim.bartlettBand.toFixed(3)})</div>
        </div>
      </div>

      {/* Chart 1: Return Path + Conditional Volatility */}
      <div className="chart-panel" style={{ marginBottom: 16 }}>
        <div className="chart-panel-header">
          <span className="chart-panel-title">Daily Return Trajectory &amp; GARCH ±2σₜ Volatility Envelope</span>
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--chart-1)' }} /> Return rₜ
            </span>
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--chart-4)' }} /> ±2σₜ envelope
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${pathPlot.W} ${pathPlot.H}`} className="chart-svg">
          {[-1, -0.5, 0, 0.5, 1].map((frac) => {
            const val = frac * pathPlot.maxAbs;
            const y = pathPlot.yScale(val);
            return (
              <g key={frac}>
                <line
                  x1={pathPlot.pad.l}
                  x2={pathPlot.W - pathPlot.pad.r}
                  y1={y}
                  y2={y}
                  className={frac === 0 ? 'chart-axis-line' : 'chart-grid-line'}
                />
                <text
                  x={pathPlot.pad.l - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="chart-axis-text"
                >
                  {(val * 100).toFixed(1)}%
                </text>
              </g>
            );
          })}
          <polyline
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth={1.1}
            strokeOpacity={0.85}
            points={pathPlot.returnPoly}
          />
          <polyline
            fill="none"
            stroke="var(--chart-4)"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            points={pathPlot.upperPoly}
          />
          <polyline
            fill="none"
            stroke="var(--chart-4)"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            points={pathPlot.lowerPoly}
          />
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const x = pathPlot.pad.l + f * pathPlot.pw;
            return (
              <text
                key={f}
                x={x}
                y={pathPlot.H - 6}
                textAnchor="middle"
                className="chart-axis-text"
              >
                t={Math.round(f * horizon)}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Bottom 2 charts */}
      <div className="charts-grid-2">
        {/* Log-scale return density vs Gaussian */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Log₁₀ Return Density vs. Gaussian N(0,1)</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-2)' }} /> Empirical
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-5)' }} /> Gaussian
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${densityPlot.W} ${densityPlot.H}`} className="chart-svg">
            {[-4, -3, -2, -1, 0].map((lp) => {
              const y = densityPlot.yScale(lp);
              return (
                <g key={lp}>
                  <line
                    x1={densityPlot.pad.l}
                    x2={densityPlot.W - densityPlot.pad.r}
                    y1={y}
                    y2={y}
                    className="chart-grid-line"
                  />
                  <text
                    x={densityPlot.pad.l - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="chart-axis-text"
                  >
                    10^{lp}
                  </text>
                </g>
              );
            })}
            {[-6, -4, -2, 0, 2, 4, 6].map((z) => {
              const x = densityPlot.xScale(z);
              return (
                <text
                  key={z}
                  x={x}
                  y={densityPlot.H - 10}
                  textAnchor="middle"
                  className="chart-axis-text"
                >
                  {z}σ
                </text>
              );
            })}
            {densityPlot.bars.map(
              (b, idx) =>
                b && (
                  <rect
                    key={idx}
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    fill="var(--chart-2)"
                    fillOpacity={0.55}
                    rx={1}
                  >
                    <title>{`z = ${b.z.toFixed(2)}σ, density = ${b.density.toExponential(2)}`}</title>
                  </rect>
                )
            )}
            <polyline
              fill="none"
              stroke="var(--chart-5)"
              strokeWidth={2}
              points={densityPlot.gaussPoly}
            />
          </svg>
        </div>

        {/* ACF(r_t) vs ACF(|r_t|) */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Autocorrelation: ACF(rₜ) vs. ACF(|rₜ|)</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-1)' }} /> ACF(rₜ)
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-3)' }} /> ACF(|rₜ|)
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${acfPlot.W} ${acfPlot.H}`} className="chart-svg">
            {[-0.1, 0, 0.1, 0.2, 0.3, 0.4].map((v) => {
              if (v > acfPlot.yMax + 0.01) return null;
              const y = acfPlot.yScale(v);
              return (
                <g key={v}>
                  <line
                    x1={acfPlot.pad.l}
                    x2={acfPlot.W - acfPlot.pad.r}
                    y1={y}
                    y2={y}
                    className={v === 0 ? 'chart-axis-line' : 'chart-grid-line'}
                  />
                  <text
                    x={acfPlot.pad.l - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="chart-axis-text"
                  >
                    {v.toFixed(1)}
                  </text>
                </g>
              );
            })}
            {/* Bartlett 95% bands */}
            {[sim.bartlettBand, -sim.bartlettBand].map((b, i) => (
              <line
                key={i}
                x1={acfPlot.pad.l}
                x2={acfPlot.W - acfPlot.pad.r}
                y1={acfPlot.yScale(b)}
                y2={acfPlot.yScale(b)}
                stroke="var(--chart-4)"
                strokeDasharray="4 3"
                strokeWidth={1}
              />
            ))}
            {Array.from({ length: 20 }, (_, i) => i + 1).map((lag) => {
              const cx = acfPlot.xScale(lag);
              const zeroY = acfPlot.yScale(0);
              const yRaw = acfPlot.yScale(sim.acfRaw[lag]);
              const yAbs = acfPlot.yScale(sim.acfAbs[lag]);
              const bw = 6.5;
              return (
                <g
                  key={lag}
                  onMouseEnter={() => setHoveredLag(lag)}
                  onMouseLeave={() => setHoveredLag(null)}
                >
                  <rect
                    x={cx - bw - 0.5}
                    y={Math.min(zeroY, yRaw)}
                    width={bw}
                    height={Math.max(1, Math.abs(zeroY - yRaw))}
                    fill="var(--chart-1)"
                    fillOpacity={hoveredLag === lag ? 1 : 0.75}
                    rx={1}
                  />
                  <rect
                    x={cx + 0.5}
                    y={Math.min(zeroY, yAbs)}
                    width={bw}
                    height={Math.max(1, Math.abs(zeroY - yAbs))}
                    fill="var(--chart-3)"
                    fillOpacity={hoveredLag === lag ? 1 : 0.85}
                    rx={1}
                  />
                  {lag % 4 === 0 && (
                    <text
                      x={cx}
                      y={acfPlot.H - 10}
                      textAnchor="middle"
                      className="chart-axis-text"
                    >
                      {lag}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }} className="mono tabular-nums">
            {hoveredLag
              ? `Lag ${hoveredLag}: ACF(r) = ${sim.acfRaw[hoveredLag].toFixed(3)}, ACF(|r|) = ${sim.acfAbs[hoveredLag].toFixed(3)}`
              : 'Hover bars to inspect lag correlations. Raw returns remain near white noise while |rₜ| exhibits slow memory decay.'}
          </div>
        </div>
      </div>
    </div>
  );
}
