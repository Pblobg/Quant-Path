import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createRng, randn } from '../utils/seededRandom';
import { fitRidge, pearsonCorr, predictRidge, sharpeRatio, std } from '../utils/stats';

export function MlPurgedCvSim() {
  const [horizonH, setHorizonH] = useState(10);
  const [trueR2, setTrueR2] = useState(0.0);
  const [embargo, setEmbargo] = useState(8);
  const [ridgeLambda, setRidgeLambda] = useState(12);
  const [nFeatures, setNFeatures] = useState(14);
  const [seed, setSeed] = useState(314);

  const sim = useMemo(() => {
    const rng = createRng(seed);
    const T = 480;
    const totalT = T + horizonH + 2;

    // Generate persistent AR(1) features X (T x p), rho = 0.90 (typical price/momentum/vol features)
    const rho = 0.90;
    const innovScale = Math.sqrt(1 - rho * rho);
    const X: number[][] = Array.from({ length: T }, () => new Array<number>(nFeatures).fill(0));
    for (let j = 0; j < nFeatures; j++) {
      let val = randn(rng);
      for (let t = 0; t < T; t++) {
        val = rho * val + innovScale * randn(rng);
        X[t][j] = val;
      }
    }

    // True sparse signal weights w*
    const trueW = Array.from({ length: nFeatures }, (_, j) => (j < 3 ? (j % 2 === 0 ? 1 : -0.8) : 0));
    const rawSignal = X.map((row) =>
      row.reduce((acc, v, j) => acc + v * trueW[j], 0)
    );
    const sigStd = Math.max(std(rawSignal, 1), 1e-6);

    // Daily returns r_t with controllable true R^2
    const dailyVol = 0.012;
    const signalWeight = Math.sqrt(trueR2) * dailyVol;
    const noiseWeight = Math.sqrt(Math.max(1 - trueR2, 0)) * dailyVol;
    const dailyR = new Array<number>(totalT);
    for (let t = 0; t < totalT; t++) {
      const sig = t < T ? (rawSignal[t] / sigStd) * signalWeight : 0;
      dailyR[t] = sig + noiseWeight * randn(rng);
    }

    // Overlapping h-day forward return target y_t = sum_{j=1..h} r_{t+j}
    const y = new Array<number>(T);
    for (let t = 0; t < T; t++) {
      let s = 0;
      for (let j = 1; j <= horizonH; j++) s += dailyR[t + j];
      y[t] = s;
    }

    const nFolds = 5;

    // 1. LEAKY RANDOM K-FOLD CV (shuffled indices, zero purging/embargo)
    const perm = Array.from({ length: T }, (_, i) => i);
    for (let i = T - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }

    const leakyPred = new Array<number>(T).fill(0);
    const leakyFoldICs: number[] = [];

    for (let f = 0; f < nFolds; f++) {
      const start = Math.floor((f * T) / nFolds);
      const end = Math.floor(((f + 1) * T) / nFolds);
      const testSet = new Set(perm.slice(start, end));
      const trainX: number[][] = [];
      const trainY: number[] = [];
      const testIdx: number[] = [];
      const testX: number[][] = [];
      const testY: number[] = [];

      for (let t = 0; t < T; t++) {
        if (testSet.has(t)) {
          testIdx.push(t);
          testX.push(X[t]);
          testY.push(y[t]);
        } else {
          trainX.push(X[t]);
          trainY.push(y[t]);
        }
      }

      const model = fitRidge(trainX, trainY, ridgeLambda);
      const preds = predictRidge(testX, model);
      preds.forEach((p, idx) => {
        leakyPred[testIdx[idx]] = p;
      });
      leakyFoldICs.push(pearsonCorr(preds, testY));
    }

    // 2. PURGED + EMBARGOED CHRONOLOGICAL CV (5 contiguous test blocks)
    const purgedPred = new Array<number>(T).fill(0);
    const purgedFoldICs: number[] = [];
    let avgPurgedCount = 0;

    for (let f = 0; f < nFolds; f++) {
      const testStart = Math.floor((f * T) / nFolds);
      const testEnd = Math.floor(((f + 1) * T) / nFolds); // exclusive

      const trainX: number[][] = [];
      const trainY: number[] = [];
      const testX: number[][] = [];
      const testY: number[] = [];
      let dropped = 0;

      for (let t = 0; t < T; t++) {
        if (t >= testStart && t < testEnd) {
          testX.push(X[t]);
          testY.push(y[t]);
        } else {
          // Purge if training label [t+1, t+h] overlaps test [testStart+1, testEnd+h]
          const overlapsBefore = t < testStart && t + horizonH >= testStart;
          // Purge + embargo after test block
          const overlapsAfter = t >= testEnd && t < testEnd + horizonH + embargo;
          if (overlapsBefore || overlapsAfter) {
            dropped++;
          } else {
            trainX.push(X[t]);
            trainY.push(y[t]);
          }
        }
      }
      avgPurgedCount += dropped / nFolds;

      const model = fitRidge(trainX, trainY, ridgeLambda);
      const preds = predictRidge(testX, model);
      for (let i = 0; i < preds.length; i++) {
        purgedPred[testStart + i] = preds[i];
      }
      purgedFoldICs.push(pearsonCorr(preds, testY));
    }

    // Strategy simulation: scale positions by sign/z-score of prediction against next-day return r_{t+1}
    const buildEquity = (preds: number[]) => {
      const pStd = Math.max(std(preds, 1), 1e-9);
      const rets: number[] = [];
      const cum: number[] = [];
      let acc = 0;
      for (let t = 0; t < T; t++) {
        const pos = Math.max(-1.5, Math.min(1.5, preds[t] / pStd));
        const r = pos * dailyR[t + 1];
        rets.push(r);
        acc += r;
        cum.push(acc);
      }
      return { rets, cum, sharpe: sharpeRatio(rets) };
    };

    const leakyStrat = buildEquity(leakyPred);
    const purgedStrat = buildEquity(purgedPred);
    const leakyIC = pearsonCorr(leakyPred, y);
    const purgedIC = pearsonCorr(purgedPred, y);

    return {
      T,
      leakyIC,
      purgedIC,
      leakySharpe: leakyStrat.sharpe,
      purgedSharpe: purgedStrat.sharpe,
      leakyCum: leakyStrat.cum,
      purgedCum: purgedStrat.cum,
      leakyFoldICs,
      purgedFoldICs,
      avgPurgedCount: Math.round(avgPurgedCount),
    };
  }, [horizonH, trueR2, embargo, ridgeLambda, nFeatures, seed]);

  // Chart 1: Equity curves
  const eqSvg = useMemo(() => {
    const W = 450;
    const H = 225;
    const pad = { l: 48, r: 16, t: 16, b: 30 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const all = [...sim.leakyCum, ...sim.purgedCum, 0];
    const minY = Math.min(...all) - 0.04;
    const maxY = Math.max(...all) + 0.04;

    const xScale = (t: number) => pad.l + (t / (sim.T - 1)) * pw;
    const yScale = (v: number) => pad.t + ((maxY - v) / Math.max(maxY - minY, 0.05)) * ph;

    const leakyPoly = sim.leakyCum.map((v, t) => `${xScale(t).toFixed(1)},${yScale(v).toFixed(1)}`).join(' ');
    const purgedPoly = sim.purgedCum.map((v, t) => `${xScale(t).toFixed(1)},${yScale(v).toFixed(1)}`).join(' ');

    return { W, H, pad, pw, ph, minY, maxY, xScale, yScale, leakyPoly, purgedPoly };
  }, [sim]);

  // Chart 2: Fold-by-fold IC bar chart
  const icSvg = useMemo(() => {
    const W = 450;
    const H = 225;
    const pad = { l: 46, r: 16, t: 16, b: 30 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const allIC = [...sim.leakyFoldICs, ...sim.purgedFoldICs, 0];
    const minIC = Math.min(...allIC);
    const maxIC = Math.max(...allIC);
    const yMin = Math.min(-0.2, minIC * 1.15 - 0.03);
    const yMax = Math.max(0.35, maxIC * 1.15 + 0.03);
    const yScale = (v: number) => {
      const clamped = Math.max(yMin, Math.min(yMax, v));
      return pad.t + ((yMax - clamped) / Math.max(yMax - yMin, 1e-6)) * ph;
    };
    const xGroup = (f: number) => pad.l + ((f + 0.5) / 5) * pw;
    const tickStep = yMax - yMin > 1.2 ? 0.4 : 0.2;
    const firstTick = Math.ceil(yMin / tickStep) * tickStep;
    const ticks: number[] = [];
    for (let v = firstTick; v <= yMax + 1e-6; v += tickStep) {
      ticks.push(Math.abs(v) < 1e-9 ? 0 : Math.round(v * 100) / 100);
    }
    if (!ticks.includes(0)) ticks.push(0);

    return { W, H, pad, pw, ph, yMin, yMax, yScale, xGroup, ticks };
  }, [sim]);

  return (
    <div>
      <div className="sim-controls-grid">
        <div className="control-group">
          <div className="control-label-row">
            <span>Label Overlap Horizon (h)</span>
            <span className="control-value tabular-nums">{horizonH} days</span>
          </div>
          <input
            type="range"
            min={1}
            max={25}
            step={1}
            value={horizonH}
            onChange={(e) => setHorizonH(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>True Signal R² (0 = Pure Noise)</span>
            <span className="control-value tabular-nums">{(trueR2 * 100).toFixed(1)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.1}
            step={0.005}
            value={trueR2}
            onChange={(e) => setTrueR2(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Embargo Buffer</span>
            <span className="control-value tabular-nums">{embargo} days</span>
          </div>
          <input
            type="range"
            min={0}
            max={25}
            step={1}
            value={embargo}
            onChange={(e) => setEmbargo(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Ridge Penalty (λ)</span>
            <span className="control-value tabular-nums">{ridgeLambda.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={100}
            step={0.5}
            value={ridgeLambda}
            onChange={(e) => setRidgeLambda(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>AR(1) Feature Count (p)</span>
            <span className="control-value tabular-nums">{nFeatures}</span>
          </div>
          <input
            type="range"
            min={4}
            max={24}
            step={2}
            value={nFeatures}
            onChange={(e) => setNFeatures(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-sm" onClick={() => setSeed((s) => s + 31)}>
            <RefreshCw size={14} /> Resample Dataset (Seed {seed})
          </button>
        </div>
      </div>

      {/* Telemetry */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Leaky K-Fold Sharpe</div>
          <div className="metric-value tabular-nums text-rose">{sim.leakySharpe.toFixed(2)}</div>
          <div className="metric-sub">OOS IC = {sim.leakyIC.toFixed(3)} (inflated by overlap!)</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Purged CV Sharpe</div>
          <div className="metric-value tabular-nums text-emerald">{sim.purgedSharpe.toFixed(2)}</div>
          <div className="metric-sub">OOS IC = {sim.purgedIC.toFixed(3)} (honest estimate)</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Leakage Mirage (ΔSR)</div>
          <div className="metric-value tabular-nums text-amber">
            {(() => {
              const raw = sim.leakySharpe - sim.purgedSharpe;
              const diff = Math.abs(raw) < 0.005 ? 0 : raw;
              return `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}`;
            })()}
          </div>
          <div className="metric-sub">
            {trueR2 === 0 ? 'Pure noise — true Sharpe is 0.00' : `True R² = ${(trueR2 * 100).toFixed(1)}%`}
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Purged + Embargoed</div>
          <div className="metric-value tabular-nums text-cyan">{sim.avgPurgedCount}</div>
          <div className="metric-sub">Avg train rows removed per fold</div>
        </div>
      </div>

      <div className="charts-grid-2" style={{ marginBottom: 16 }}>
        {/* Cumulative Equity Curves */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Backtest Equity: Leaky K-Fold vs. Purged CV</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-5)' }} /> Leaky K-Fold
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-3)' }} /> Purged CV
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${eqSvg.W} ${eqSvg.H}`} className="chart-svg">
            {[0, 0.33, 0.66, 1].map((f) => {
              const v = eqSvg.minY + f * (eqSvg.maxY - eqSvg.minY);
              const y = eqSvg.yScale(v);
              return (
                <g key={f}>
                  <line x1={eqSvg.pad.l} x2={eqSvg.W - eqSvg.pad.r} y1={y} y2={y} className="chart-grid-line" />
                  <text x={eqSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {(v * 100).toFixed(0)}%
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
            <polyline fill="none" stroke="var(--chart-5)" strokeWidth={2.2} points={eqSvg.leakyPoly} />
            <polyline fill="none" stroke="var(--chart-3)" strokeWidth={2.2} points={eqSvg.purgedPoly} />
          </svg>
        </div>

        {/* Fold-by-Fold IC */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Fold-by-Fold Information Coefficient (IC)</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-5)' }} /> Leaky
              </span>
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-3)' }} /> Purged
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${icSvg.W} ${icSvg.H}`} className="chart-svg">
            {icSvg.ticks.map((v) => {
              const y = icSvg.yScale(v);
              return (
                <g key={v}>
                  <line
                    x1={icSvg.pad.l}
                    x2={icSvg.W - icSvg.pad.r}
                    y1={y}
                    y2={y}
                    className={v === 0 ? 'chart-axis-line' : 'chart-grid-line'}
                  />
                  <text x={icSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {v.toFixed(1)}
                  </text>
                </g>
              );
            })}
            {sim.leakyFoldICs.map((lic, f) => {
              const pic = sim.purgedFoldICs[f];
              const cx = icSvg.xGroup(f);
              const y0 = icSvg.yScale(0);
              const yL = icSvg.yScale(lic);
              const yP = icSvg.yScale(pic);
              return (
                <g key={f}>
                  <rect
                    x={cx - 19}
                    y={Math.min(y0, yL)}
                    width={17}
                    height={Math.max(1, Math.abs(y0 - yL))}
                    fill="var(--chart-5)"
                    fillOpacity={0.82}
                    rx={2}
                  >
                    <title>{`Fold ${f + 1} Leaky IC = ${lic.toFixed(3)}`}</title>
                  </rect>
                  <rect
                    x={cx + 2}
                    y={Math.min(y0, yP)}
                    width={17}
                    height={Math.max(1, Math.abs(y0 - yP))}
                    fill="var(--chart-3)"
                    fillOpacity={0.85}
                    rx={2}
                  >
                    <title>{`Fold ${f + 1} Purged IC = ${pic.toFixed(3)}`}</title>
                  </rect>
                  <text x={cx} y={icSvg.H - 10} textAnchor="middle" className="chart-axis-text">
                    Fold {f + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Purged + Embargo Split Schematic (Fold 3 of 5) */}
      <div className="chart-panel">
        <div className="chart-panel-header">
          <span className="chart-panel-title">Purged &amp; Embargoed Split Geometry (Fold 3 of 5 Illustrated)</span>
          <div className="chart-legend">
            <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--chart-1)' }} /> Train</span>
            <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--chart-5)' }} /> Purged ({horizonH}d)</span>
            <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--chart-3)' }} /> Test Block</span>
            <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--chart-4)' }} /> Embargo ({embargo}d)</span>
          </div>
        </div>
        <div style={{ display: 'flex', height: 22, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border-default)' }}>
          <div style={{ flex: Math.max(1, 192 - horizonH), background: 'var(--chart-1)', opacity: 0.78 }} title="Train (Pre-test)" />
          <div style={{ flex: Math.max(0.5, horizonH), background: 'var(--chart-5)', opacity: 0.9 }} title="Purged Pre-test Overlap" />
          <div style={{ flex: 96, background: 'var(--chart-3)', opacity: 0.9 }} title="Test Fold" />
          <div style={{ flex: Math.max(0.5, horizonH), background: 'var(--chart-5)', opacity: 0.9 }} title="Purged Post-test Overlap" />
          {embargo > 0 && (
            <div style={{ flex: embargo, background: 'var(--chart-4)', opacity: 0.9 }} title="Embargo Buffer" />
          )}
          <div style={{ flex: Math.max(1, 192 - horizonH - embargo), background: 'var(--chart-1)', opacity: 0.78 }} title="Train (Post-embargo)" />
        </div>
      </div>
    </div>
  );
}
