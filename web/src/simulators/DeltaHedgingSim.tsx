import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createRng, randn } from '../utils/seededRandom';
import { blackScholesCall, histogram, mean, std } from '../utils/stats';

function runHedgingBatch(params: {
  nSteps: number;
  sigmaReal: number;
  sigmaImp: number;
  costBps: number;
  useLeland: boolean;
  nPaths: number;
  seed: number;
}) {
  const { nSteps, sigmaReal, sigmaImp, costBps, useLeland, nPaths, seed } = params;
  const rng = createRng(seed);
  const S0 = 100;
  const K = 100;
  const T = 0.5;
  const r = 0.03;
  const dt = T / nSteps;
  const sqrtDt = Math.sqrt(dt);
  const kRate = costBps / 10000;

  // Leland modified volatility for a short call option (convexity > 0)
  const lelandFactor =
    kRate > 0 ? Math.sqrt(2 / Math.PI) * ((2 * kRate) / Math.max(sigmaImp * sqrtDt, 1e-6)) : 0;
  const hedgeSigma = useLeland ? sigmaImp * Math.sqrt(1 + lelandFactor) : sigmaImp;

  const initBs = blackScholesCall(S0, K, T, r, hedgeSigma);
  const pnls: number[] = new Array(nPaths);
  const costs: number[] = new Array(nPaths);

  let sampleSpots: number[] = [];
  let sampleDeltas: number[] = [];

  for (let p = 0; p < nPaths; p++) {
    let S = S0;
    let delta = initBs.delta;
    let totalCost = kRate * Math.abs(delta) * S;
    let cash = initBs.price - delta * S - totalCost;

    const record = p === 0;
    if (record) {
      sampleSpots = [S];
      sampleDeltas = [delta];
    }

    for (let step = 1; step <= nSteps; step++) {
      const z = randn(rng);
      S = S * Math.exp((r - 0.5 * sigmaReal * sigmaReal) * dt + sigmaReal * sqrtDt * z);
      cash *= Math.exp(r * dt);

      const tau = Math.max(T - step * dt, 0);
      if (step < nSteps) {
        const bs = blackScholesCall(S, K, tau, r, hedgeSigma);
        const dDelta = bs.delta - delta;
        const tc = kRate * Math.abs(dDelta) * S;
        totalCost += tc;
        cash -= dDelta * S + tc;
        delta = bs.delta;
      }

      if (record) {
        sampleSpots.push(S);
        sampleDeltas.push(delta);
      }
    }

    // Settle short call payoff at T
    const payoff = Math.max(S - K, 0);
    // Unwind remaining delta shares at T
    const unwindCost = kRate * Math.abs(delta) * S;
    totalCost += unwindCost;
    const finalPnl = cash + delta * S - unwindCost - payoff;
    pnls[p] = finalPnl;
    costs[p] = totalCost;
  }

  return {
    pnls,
    meanPnl: mean(pnls),
    stdPnl: std(pnls, 1),
    meanCost: mean(costs),
    initPremium: initBs.price,
    hedgeSigma,
    sampleSpots,
    sampleDeltas,
  };
}

export function DeltaHedgingSim() {
  const [nSteps, setNSteps] = useState(52);
  const [sigmaReal, setSigmaReal] = useState(0.24);
  const [sigmaImp, setSigmaImp] = useState(0.24);
  const [costBps, setCostBps] = useState(8);
  const [useLeland, setUseLeland] = useState(false);
  const [seed, setSeed] = useState(101);

  const mainSim = useMemo(
    () =>
      runHedgingBatch({
        nSteps,
        sigmaReal,
        sigmaImp,
        costBps,
        useLeland,
        nPaths: 120,
        seed,
      }),
    [nSteps, sigmaReal, sigmaImp, costBps, useLeland, seed]
  );

  // Sweep across rebalance frequencies to show replication std vs transaction cost drag
  const frontier = useMemo(() => {
    const grid = [12, 26, 52, 100, 180, 252];
    return grid.map((n) => {
      const res = runHedgingBatch({
        nSteps: n,
        sigmaReal,
        sigmaImp,
        costBps,
        useLeland,
        nPaths: 70,
        seed: seed + 7,
      });
      return { n, stdPnl: res.stdPnl, meanCost: res.meanCost };
    });
  }, [sigmaReal, sigmaImp, costBps, useLeland, seed]);

  const pnlHist = useMemo(() => {
    const absMax = Math.max(
      2.5,
      ...mainSim.pnls.map((v) => Math.abs(v))
    );
    return histogram(mainSim.pnls, 24, -absMax, absMax);
  }, [mainSim.pnls]);

  // SVG 1: P&L Histogram
  const histSvg = useMemo(() => {
    const W = 450;
    const H = 225;
    const pad = { l: 42, r: 16, t: 16, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const maxCount = Math.max(1, ...pnlHist.counts);
    const xScale = (v: number) =>
      pad.l + ((v - pnlHist.min) / Math.max(pnlHist.max - pnlHist.min, 1e-6)) * pw;
    const yScale = (c: number) => pad.t + ph * (1 - c / maxCount);
    return { W, H, pad, pw, ph, maxCount, xScale, yScale };
  }, [pnlHist]);

  // SVG 2: Sample Spot & Delta
  const pathSvg = useMemo(() => {
    const W = 450;
    const H = 225;
    const pad = { l: 44, r: 42, t: 16, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const sMin = Math.min(...mainSim.sampleSpots, 88);
    const sMax = Math.max(...mainSim.sampleSpots, 112);
    const n = mainSim.sampleSpots.length;

    const xScale = (i: number) => pad.l + (i / Math.max(n - 1, 1)) * pw;
    const ySpot = (s: number) => pad.t + ((sMax - s) / Math.max(sMax - sMin, 1)) * ph;
    const yDelta = (d: number) => pad.t + (1 - d) * ph;

    const spotPoly = mainSim.sampleSpots
      .map((s, i) => `${xScale(i).toFixed(1)},${ySpot(s).toFixed(1)}`)
      .join(' ');
    const deltaPoly = mainSim.sampleDeltas
      .map((d, i) => `${xScale(i).toFixed(1)},${yDelta(d).toFixed(1)}`)
      .join(' ');

    return { W, H, pad, pw, ph, sMin, sMax, xScale, ySpot, yDelta, spotPoly, deltaPoly };
  }, [mainSim.sampleSpots, mainSim.sampleDeltas]);

  // SVG 3: Replication Std vs Cost Drag across N
  const tradeSvg = useMemo(() => {
    const W = 920;
    const H = 195;
    const pad = { l: 52, r: 22, t: 16, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const maxY = Math.max(
      1.2,
      ...frontier.map((f) => Math.max(f.stdPnl, f.meanCost))
    ) * 1.12;
    const xScale = (i: number) => pad.l + (i / (frontier.length - 1)) * pw;
    const yScale = (v: number) => pad.t + ph * (1 - v / maxY);

    const stdPoly = frontier
      .map((f, i) => `${xScale(i).toFixed(1)},${yScale(f.stdPnl).toFixed(1)}`)
      .join(' ');
    const costPoly = frontier
      .map((f, i) => `${xScale(i).toFixed(1)},${yScale(f.meanCost).toFixed(1)}`)
      .join(' ');

    return { W, H, pad, pw, ph, maxY, xScale, yScale, stdPoly, costPoly };
  }, [frontier]);

  return (
    <div>
      <div className="sim-controls-grid">
        <div className="control-group">
          <div className="control-label-row">
            <span>Rebalance Steps (N)</span>
            <span className="control-value tabular-nums">{nSteps}</span>
          </div>
          <input
            type="range"
            min={10}
            max={252}
            step={2}
            value={nSteps}
            onChange={(e) => setNSteps(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Realized Vol (σ_real)</span>
            <span className="control-value tabular-nums">{(sigmaReal * 100).toFixed(0)}%</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={0.5}
            step={0.01}
            value={sigmaReal}
            onChange={(e) => setSigmaReal(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Implied Vol (σ_imp)</span>
            <span className="control-value tabular-nums">{(sigmaImp * 100).toFixed(0)}%</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={0.5}
            step={0.01}
            value={sigmaImp}
            onChange={(e) => setSigmaImp(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Proportional Cost</span>
            <span className="control-value tabular-nums">{costBps} bps</span>
          </div>
          <input
            type="range"
            min={0}
            max={40}
            step={1}
            value={costBps}
            onChange={(e) => setCostBps(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group" style={{ justifyContent: 'center' }}>
          <button
            type="button"
            role="switch"
            aria-checked={useLeland}
            className="toggle-switch"
            style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }}
            onClick={() => setUseLeland((v) => !v)}
          >
            <span className={`toggle-pill ${useLeland ? 'on' : ''}`}>
              <span className="toggle-knob" />
            </span>
            <span>Leland Modified Vol</span>
          </button>
        </div>

        <div className="control-group" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSeed((s) => s + 13)}
          >
            <RefreshCw size={14} /> Resample 120 Paths
          </button>
        </div>
      </div>

      {/* Telemetry */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Mean Hedging P&amp;L</div>
          <div
            className={`metric-value tabular-nums ${
              mainSim.meanPnl >= 0 ? 'text-emerald' : 'text-rose'
            }`}
          >
            {mainSim.meanPnl >= 0 ? '+' : ''}${mainSim.meanPnl.toFixed(2)}
          </div>
          <div className="metric-sub">
            Option Sold: ${mainSim.initPremium.toFixed(2)} (ATM 6M Call)
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Replication Std (Tracking Err)</div>
          <div className="metric-value tabular-nums text-cyan">
            ${mainSim.stdPnl.toFixed(2)}
          </div>
          <div className="metric-sub">
            {((mainSim.stdPnl / Math.max(mainSim.initPremium, 0.01)) * 100).toFixed(1)}% of option premium
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Mean Transaction Cost</div>
          <div className="metric-value tabular-nums text-amber">
            ${mainSim.meanCost.toFixed(2)}
          </div>
          <div className="metric-sub">Scales as O(k · √N)</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Effective Hedge Vol</div>
          <div className="metric-value tabular-nums">
            {(mainSim.hedgeSigma * 100).toFixed(2)}%
          </div>
          <div className="metric-sub">
            {useLeland ? `Leland uplift +${((mainSim.hedgeSigma - sigmaImp) * 100).toFixed(2)}%` : `Mismatch: ${((sigmaImp - sigmaReal) * 100).toFixed(0)}%`}
          </div>
        </div>
      </div>

      <div className="charts-grid-2" style={{ marginBottom: 16 }}>
        {/* P&L Histogram */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Terminal Hedging P&amp;L Distribution (120 Paths)</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-3)' }} /> Profit
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-5)' }} /> Loss
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${histSvg.W} ${histSvg.H}`} className="chart-svg">
            {[0, 0.5, 1].map((f) => {
              const y = histSvg.pad.t + histSvg.ph * (1 - f);
              return (
                <g key={f}>
                  <line
                    x1={histSvg.pad.l}
                    x2={histSvg.W - histSvg.pad.r}
                    y1={y}
                    y2={y}
                    className="chart-grid-line"
                  />
                  <text x={histSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {Math.round(f * histSvg.maxCount)}
                  </text>
                </g>
              );
            })}
            {pnlHist.centers.map((c, idx) => {
              const cnt = pnlHist.counts[idx];
              const x = histSvg.xScale(c - pnlHist.binWidth * 0.44);
              const w = Math.max(
                2,
                (pnlHist.binWidth * 0.88 / Math.max(pnlHist.max - pnlHist.min, 1e-6)) * histSvg.pw
              );
              const y = histSvg.yScale(cnt);
              const h = histSvg.pad.t + histSvg.ph - y;
              return (
                <rect
                  key={idx}
                  x={x}
                  y={y}
                  width={w}
                  height={Math.max(0, h)}
                  fill={c >= 0 ? 'var(--chart-3)' : 'var(--chart-5)'}
                  fillOpacity={0.75}
                  rx={1.5}
                >
                  <title>{`P&L ≈ $${c.toFixed(2)}: ${cnt} paths`}</title>
                </rect>
              );
            })}
            {/* Zero line */}
            <line
              x1={histSvg.xScale(0)}
              x2={histSvg.xScale(0)}
              y1={histSvg.pad.t}
              y2={histSvg.pad.t + histSvg.ph}
              stroke="var(--text-primary)"
              strokeDasharray="3 3"
              strokeWidth={1.2}
            />
            {/* Mean line */}
            <line
              x1={histSvg.xScale(mainSim.meanPnl)}
              x2={histSvg.xScale(mainSim.meanPnl)}
              y1={histSvg.pad.t}
              y2={histSvg.pad.t + histSvg.ph}
              stroke="var(--chart-4)"
              strokeWidth={2}
            />
            {[pnlHist.min, 0, pnlHist.max].map((v, i) => (
              <text
                key={i}
                x={histSvg.xScale(v)}
                y={histSvg.H - 10}
                textAnchor="middle"
                className="chart-axis-text"
              >
                ${v.toFixed(1)}
              </text>
            ))}
          </svg>
        </div>

        {/* Sample Spot & Delta Path */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Sample Path #1: Spot Sₜ vs. Hedge Ratio Δₜ</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-2)' }} /> Spot Sₜ
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-1)' }} /> Delta Δₜ
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${pathSvg.W} ${pathSvg.H}`} className="chart-svg">
            {[0, 0.25, 0.5, 0.75, 1].map((d) => {
              const y = pathSvg.yDelta(d);
              const spotVal = pathSvg.sMin + d * (pathSvg.sMax - pathSvg.sMin);
              return (
                <g key={d}>
                  <line
                    x1={pathSvg.pad.l}
                    x2={pathSvg.W - pathSvg.pad.r}
                    y1={y}
                    y2={y}
                    className="chart-grid-line"
                  />
                  <text x={pathSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {spotVal.toFixed(0)}
                  </text>
                  <text
                    x={pathSvg.W - pathSvg.pad.r + 6}
                    y={y + 3}
                    textAnchor="start"
                    className="chart-axis-text"
                  >
                    {d.toFixed(2)}
                  </text>
                </g>
              );
            })}
            {/* Strike line K=100 */}
            <line
              x1={pathSvg.pad.l}
              x2={pathSvg.W - pathSvg.pad.r}
              y1={pathSvg.ySpot(100)}
              y2={pathSvg.ySpot(100)}
              stroke="var(--chart-4)"
              strokeDasharray="4 3"
              strokeWidth={1}
            />
            <polyline fill="none" stroke="var(--chart-2)" strokeWidth={1.8} points={pathSvg.spotPoly} />
            <polyline fill="none" stroke="var(--chart-1)" strokeWidth={1.8} points={pathSvg.deltaPoly} />
            <text x={pathSvg.pad.l} y={pathSvg.H - 10} className="chart-axis-text">
              t = 0
            </text>
            <text
              x={pathSvg.W - pathSvg.pad.r}
              y={pathSvg.H - 10}
              textAnchor="end"
              className="chart-axis-text"
            >
              t = 0.5y (T)
            </text>
          </svg>
        </div>
      </div>

      {/* Trade-off Chart: Replication Std vs Transaction Cost Drag */}
      <div className="chart-panel">
        <div className="chart-panel-header">
          <span className="chart-panel-title">
            Discrete Rebalancing Trade-Off: Replication Std (∝ N⁻¹/²) vs. Cost Drag (∝ √N)
          </span>
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--chart-2)' }} /> Replication Std ($)
            </span>
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--chart-4)' }} /> Mean Cost Drag ($)
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${tradeSvg.W} ${tradeSvg.H}`} className="chart-svg">
          {[0, 0.33, 0.66, 1].map((f) => {
            const v = f * tradeSvg.maxY;
            const y = tradeSvg.yScale(v);
            return (
              <g key={f}>
                <line
                  x1={tradeSvg.pad.l}
                  x2={tradeSvg.W - tradeSvg.pad.r}
                  y1={y}
                  y2={y}
                  className="chart-grid-line"
                />
                <text x={tradeSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                  ${v.toFixed(2)}
                </text>
              </g>
            );
          })}
          <polyline fill="none" stroke="var(--chart-2)" strokeWidth={2.2} points={tradeSvg.stdPoly} />
          <polyline fill="none" stroke="var(--chart-4)" strokeWidth={2.2} points={tradeSvg.costPoly} />
          {frontier.map((f, i) => {
            const x = tradeSvg.xScale(i);
            return (
              <g key={f.n}>
                <circle cx={x} cy={tradeSvg.yScale(f.stdPnl)} r={4} fill="var(--chart-2)">
                  <title>{`N=${f.n}: Std = $${f.stdPnl.toFixed(2)}`}</title>
                </circle>
                <circle cx={x} cy={tradeSvg.yScale(f.meanCost)} r={4} fill="var(--chart-4)">
                  <title>{`N=${f.n}: Cost = $${f.meanCost.toFixed(2)}`}</title>
                </circle>
                <text x={x} y={tradeSvg.H - 10} textAnchor="middle" className="chart-axis-text">
                  N={f.n}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
