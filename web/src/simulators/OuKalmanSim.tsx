import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createRng, randn } from '../utils/seededRandom';
import { maxDrawdownFromCumReturns, sharpeRatio } from '../utils/stats';

export function OuKalmanSim() {
  const [theta, setTheta] = useState(0.14);
  const [betaDrift, setBetaDrift] = useState(0.014);
  const [qNoise, setQNoise] = useState(0.0012);
  const [zEntry, setZEntry] = useState(1.75);
  const [costBps, setCostBps] = useState(4);
  const [seed, setSeed] = useState(77);

  const sim = useMemo(() => {
    const rng = createRng(seed);
    const T = 460;
    const calWindow = 120;
    const sigmaX = 0.015;
    const sigmaS = 0.011;

    const logX = new Array<number>(T);
    const logY = new Array<number>(T);
    const trueBeta = new Array<number>(T);
    const spread = new Array<number>(T);

    logX[0] = 4.6;
    trueBeta[0] = 1.15;
    spread[0] = 0;
    logY[0] = 0.2 + trueBeta[0] * logX[0] + spread[0];

    for (let t = 1; t < T; t++) {
      logX[t] = logX[t - 1] + sigmaX * randn(rng);
      // Drifting hedge ratio with a mid-sample structural tilt
      const regimeBump = t === 250 ? 0.14 : 0;
      trueBeta[t] = trueBeta[t - 1] + betaDrift * randn(rng) + regimeBump;
      spread[t] = spread[t - 1] * (1 - theta) + sigmaS * randn(rng);
      logY[t] = 0.2 + trueBeta[t] * logX[t] + spread[t];
    }

    // 1. Static OLS fitted on calibration window [0, calWindow)
    let mx = 0;
    let my = 0;
    for (let t = 0; t < calWindow; t++) {
      mx += logX[t];
      my += logY[t];
    }
    mx /= calWindow;
    my /= calWindow;
    let covXY = 0;
    let varX = 0;
    for (let t = 0; t < calWindow; t++) {
      covXY += (logX[t] - mx) * (logY[t] - my);
      varX += (logX[t] - mx) * (logX[t] - mx);
    }
    const olsBeta = covXY / Math.max(varX, 1e-12);
    const olsAlpha = my - olsBeta * mx;

    const olsResiduals = new Array<number>(T);
    let olsResSum = 0;
    let olsResSq = 0;
    for (let t = 0; t < T; t++) {
      olsResiduals[t] = logY[t] - (olsAlpha + olsBeta * logX[t]);
      if (t < calWindow) {
        olsResSum += olsResiduals[t];
        olsResSq += olsResiduals[t] * olsResiduals[t];
      }
    }
    const olsResMean = olsResSum / calWindow;
    const olsResStd = Math.sqrt(Math.max(olsResSq / calWindow - olsResMean * olsResMean, 1e-8));
    const olsZ = olsResiduals.map((e) => (e - olsResMean) / olsResStd);

    // 2. Online 2D Kalman Filter: state = [alpha, beta]^T, obs = [1, logX[t]]
    let aHat = olsAlpha;
    let bHat = olsBeta;
    let p00 = 0.05;
    let p01 = 0;
    let p11 = 0.05;
    const R = sigmaS * sigmaS * 1.4;
    const qAlpha = qNoise * 0.15;
    const qBeta = qNoise;

    const kalmanBeta = new Array<number>(T);
    const kalmanZ = new Array<number>(T);

    for (let t = 0; t < T; t++) {
      // Predict covariance: P = P + Q
      p00 += qAlpha;
      p11 += qBeta;

      const x = logX[t];
      const yPred = aHat + bHat * x;
      const innov = logY[t] - yPred;

      // S = H P H^T + R
      const S = p00 + 2 * x * p01 + x * x * p11 + R;
      kalmanZ[t] = innov / Math.sqrt(Math.max(S, 1e-10));

      // Kalman Gain K = P H^T / S
      const k0 = (p00 + p01 * x) / S;
      const k1 = (p01 + p11 * x) / S;

      // State update
      aHat += k0 * innov;
      bHat += k1 * innov;
      kalmanBeta[t] = bHat;

      // Covariance update: P = (I - K H) P
      const np00 = (1 - k0) * p00 - k0 * x * p01;
      const np01 = (1 - k0) * p01 - k0 * x * p11;
      const np11 = -k1 * p01 + (1 - k1 * x) * p11;
      p00 = Math.max(np00, 1e-9);
      p01 = np01;
      p11 = Math.max(np11, 1e-9);
    }

    // 3. OOS Pair Trading Simulation (t >= calWindow)
    const zExit = 0.35;
    const tc = costBps / 10000;
    const oosLen = T - calWindow;
    const kalmanRet: number[] = [];
    const olsRet: number[] = [];
    const kalmanCum: number[] = [];
    const olsCum: number[] = [];

    let posK = 0;
    let posO = 0;
    let cumK = 0;
    let cumO = 0;
    let tradesK = 0;

    for (let t = calWindow; t < T; t++) {
      const dY = logY[t] - logY[t - 1];
      const dX = logX[t] - logX[t - 1];

      // Realize P&L from previous day's position (zero look-ahead)
      const rK = posK * (dY - kalmanBeta[t - 1] * dX) / (1 + Math.abs(kalmanBeta[t - 1]));
      const rO = posO * (dY - olsBeta * dX) / (1 + Math.abs(olsBeta));

      // Signal update at t
      let nextPosK = posK;
      if (kalmanZ[t] > zEntry) nextPosK = -1;
      else if (kalmanZ[t] < -zEntry) nextPosK = 1;
      else if (Math.abs(kalmanZ[t]) < zExit) nextPosK = 0;

      let nextPosO = posO;
      if (olsZ[t] > zEntry) nextPosO = -1;
      else if (olsZ[t] < -zEntry) nextPosO = 1;
      else if (Math.abs(olsZ[t]) < zExit) nextPosO = 0;

      const costK = Math.abs(nextPosK - posK) * tc;
      const costO = Math.abs(nextPosO - posO) * tc;
      if (nextPosK !== posK) tradesK++;

      const netK = rK - costK;
      const netO = rO - costO;
      kalmanRet.push(netK);
      olsRet.push(netO);
      cumK += netK;
      cumO += netO;
      kalmanCum.push(cumK);
      olsCum.push(cumO);

      posK = nextPosK;
      posO = nextPosO;
    }

    // Beta tracking RMSE on OOS
    let errK = 0;
    let errO = 0;
    for (let t = calWindow; t < T; t++) {
      const dk = kalmanBeta[t] - trueBeta[t];
      const doVal = olsBeta - trueBeta[t];
      errK += dk * dk;
      errO += doVal * doVal;
    }

    return {
      T,
      calWindow,
      trueBeta,
      kalmanBeta,
      olsBeta,
      kalmanZ,
      kalmanCum,
      olsCum,
      sharpeK: sharpeRatio(kalmanRet),
      sharpeO: sharpeRatio(olsRet),
      mddK: maxDrawdownFromCumReturns(kalmanCum),
      rmseK: Math.sqrt(errK / oosLen),
      rmseO: Math.sqrt(errO / oosLen),
      tradesK,
    };
  }, [theta, betaDrift, qNoise, zEntry, costBps, seed]);

  // Chart 1: Beta tracking
  const betaSvg = useMemo(() => {
    const W = 450;
    const H = 220;
    const pad = { l: 46, r: 16, t: 16, b: 30 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const all = [...sim.trueBeta, ...sim.kalmanBeta, sim.olsBeta];
    const minB = Math.min(...all) - 0.05;
    const maxB = Math.max(...all) + 0.05;

    const xScale = (t: number) => pad.l + (t / (sim.T - 1)) * pw;
    const yScale = (b: number) => pad.t + ((maxB - b) / Math.max(maxB - minB, 0.05)) * ph;

    const truePoly = sim.trueBeta.map((b, t) => `${xScale(t).toFixed(1)},${yScale(b).toFixed(1)}`).join(' ');
    const kalmanPoly = sim.kalmanBeta.map((b, t) => `${xScale(t).toFixed(1)},${yScale(b).toFixed(1)}`).join(' ');
    const olsY = yScale(sim.olsBeta);

    return { W, H, pad, pw, ph, minB, maxB, xScale, yScale, truePoly, kalmanPoly, olsY };
  }, [sim]);

  // Chart 2: Innovation z-score
  const zSvg = useMemo(() => {
    const W = 450;
    const H = 220;
    const pad = { l: 42, r: 16, t: 16, b: 30 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const zLim = Math.max(3.5, zEntry + 1.0);

    const xScale = (t: number) => pad.l + (t / (sim.T - 1)) * pw;
    const yScale = (z: number) => {
      const clamped = Math.max(-zLim, Math.min(zLim, z));
      return pad.t + ((zLim - clamped) / (2 * zLim)) * ph;
    };
    const zPoly = sim.kalmanZ.map((z, t) => `${xScale(t).toFixed(1)},${yScale(z).toFixed(1)}`).join(' ');
    return { W, H, pad, pw, ph, zLim, xScale, yScale, zPoly };
  }, [sim, zEntry]);

  // Chart 3: Cumulative Net P&L (OOS)
  const pnlSvg = useMemo(() => {
    const W = 920;
    const H = 195;
    const pad = { l: 54, r: 18, t: 16, b: 30 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const all = [...sim.kalmanCum, ...sim.olsCum, 0];
    const minP = Math.min(...all) - 0.02;
    const maxP = Math.max(...all) + 0.02;

    const n = sim.kalmanCum.length;
    const xScale = (i: number) => pad.l + (i / Math.max(n - 1, 1)) * pw;
    const yScale = (v: number) => pad.t + ((maxP - v) / Math.max(maxP - minP, 0.02)) * ph;

    const kPoly = sim.kalmanCum.map((v, i) => `${xScale(i).toFixed(1)},${yScale(v).toFixed(1)}`).join(' ');
    const oPoly = sim.olsCum.map((v, i) => `${xScale(i).toFixed(1)},${yScale(v).toFixed(1)}`).join(' ');

    return { W, H, pad, pw, ph, minP, maxP, xScale, yScale, kPoly, oPoly };
  }, [sim]);

  return (
    <div>
      <div className="sim-controls-grid">
        <div className="control-group">
          <div className="control-label-row">
            <span>OU Mean Reversion (θ)</span>
            <span className="control-value tabular-nums">{theta.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.03}
            max={0.4}
            step={0.01}
            value={theta}
            onChange={(e) => setTheta(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>True β Drift Vol (σ_β)</span>
            <span className="control-value tabular-nums">{betaDrift.toFixed(3)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.035}
            step={0.002}
            value={betaDrift}
            onChange={(e) => setBetaDrift(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Kalman Process Noise (Q)</span>
            <span className="control-value tabular-nums">{qNoise.toExponential(1)}</span>
          </div>
          <input
            type="range"
            min={-4.5}
            max={-2.0}
            step={0.1}
            value={Math.log10(qNoise)}
            onChange={(e) => setQNoise(Math.pow(10, parseFloat(e.target.value)))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Entry Threshold (±z)</span>
            <span className="control-value tabular-nums">{zEntry.toFixed(2)}σ</span>
          </div>
          <input
            type="range"
            min={1.0}
            max={3.0}
            step={0.05}
            value={zEntry}
            onChange={(e) => setZEntry(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Transaction Cost</span>
            <span className="control-value tabular-nums">{costBps} bps</span>
          </div>
          <input
            type="range"
            min={0}
            max={15}
            step={1}
            value={costBps}
            onChange={(e) => setCostBps(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-sm" onClick={() => setSeed((s) => s + 19)}>
            <RefreshCw size={14} /> New Pair Path (Seed {seed})
          </button>
        </div>
      </div>

      {/* Telemetry */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Kalman OOS Net Sharpe</div>
          <div className={`metric-value tabular-nums ${sim.sharpeK >= 1 ? 'text-emerald' : 'text-cyan'}`}>
            {sim.sharpeK.toFixed(2)}
          </div>
          <div className="metric-sub">Half-life: {(Math.log(2) / Math.max(theta, 0.01)).toFixed(1)} days</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Static OLS OOS Sharpe</div>
          <div className={`metric-value tabular-nums ${sim.sharpeO < 0.3 ? 'text-rose' : 'text-amber'}`}>
            {sim.sharpeO.toFixed(2)}
          </div>
          <div className="metric-sub">Frozen after t = {sim.calWindow}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Hedge Ratio β RMSE</div>
          <div className="metric-value tabular-nums text-emerald">{sim.rmseK.toFixed(3)}</div>
          <div className="metric-sub">vs Static OLS RMSE: {sim.rmseO.toFixed(3)}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Kalman Max Drawdown</div>
          <div className="metric-value tabular-nums text-amber">{(sim.mddK * 100).toFixed(1)}%</div>
          <div className="metric-sub">{sim.tradesK} position changes OOS</div>
        </div>
      </div>

      <div className="charts-grid-2" style={{ marginBottom: 16 }}>
        {/* True vs Kalman vs OLS Beta */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Dynamic Hedge Ratio βₜ: True vs. Kalman vs. OLS</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--text-muted)' }} /> True βₜ
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-2)' }} /> Kalman
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-5)' }} /> Static OLS
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${betaSvg.W} ${betaSvg.H}`} className="chart-svg">
            {[0, 0.33, 0.66, 1].map((f) => {
              const v = betaSvg.minB + f * (betaSvg.maxB - betaSvg.minB);
              const y = betaSvg.yScale(v);
              return (
                <g key={f}>
                  <line x1={betaSvg.pad.l} x2={betaSvg.W - betaSvg.pad.r} y1={y} y2={y} className="chart-grid-line" />
                  <text x={betaSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {v.toFixed(2)}
                  </text>
                </g>
              );
            })}
            {/* Calibration cutoff */}
            <line
              x1={betaSvg.xScale(sim.calWindow)}
              x2={betaSvg.xScale(sim.calWindow)}
              y1={betaSvg.pad.t}
              y2={betaSvg.pad.t + betaSvg.ph}
              stroke="var(--chart-4)"
              strokeDasharray="3 3"
            />
            <line
              x1={betaSvg.pad.l}
              x2={betaSvg.W - betaSvg.pad.r}
              y1={betaSvg.olsY}
              y2={betaSvg.olsY}
              stroke="var(--chart-5)"
              strokeWidth={1.6}
              strokeDasharray="5 3"
            />
            <polyline fill="none" stroke="var(--text-muted)" strokeWidth={1.6} points={betaSvg.truePoly} />
            <polyline fill="none" stroke="var(--chart-2)" strokeWidth={2} points={betaSvg.kalmanPoly} />
            <text x={betaSvg.xScale(sim.calWindow) + 4} y={betaSvg.pad.t + 11} className="chart-axis-text">
              OOS →
            </text>
          </svg>
        </div>

        {/* Innovation z-score */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Kalman Innovation z-Score &amp; ±z_entry Bands</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-1)' }} /> zₜ
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-4)' }} /> ±{zEntry.toFixed(2)}σ
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${zSvg.W} ${zSvg.H}`} className="chart-svg">
            {[-3, -2, -1, 0, 1, 2, 3].map((v) => {
              if (Math.abs(v) > zSvg.zLim) return null;
              const y = zSvg.yScale(v);
              return (
                <g key={v}>
                  <line
                    x1={zSvg.pad.l}
                    x2={zSvg.W - zSvg.pad.r}
                    y1={y}
                    y2={y}
                    className={v === 0 ? 'chart-axis-line' : 'chart-grid-line'}
                  />
                  <text x={zSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {v}σ
                  </text>
                </g>
              );
            })}
            {[zEntry, -zEntry].map((b, i) => (
              <line
                key={i}
                x1={zSvg.pad.l}
                x2={zSvg.W - zSvg.pad.r}
                y1={zSvg.yScale(b)}
                y2={zSvg.yScale(b)}
                stroke="var(--chart-4)"
                strokeWidth={1.4}
                strokeDasharray="4 3"
              />
            ))}
            <polyline fill="none" stroke="var(--chart-1)" strokeWidth={1.35} points={zSvg.zPoly} />
          </svg>
        </div>
      </div>

      {/* OOS Cumulative Net P&L */}
      <div className="chart-panel">
        <div className="chart-panel-header">
          <span className="chart-panel-title">Out-of-Sample Cumulative Net Return (After Transaction Costs)</span>
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--chart-3)' }} /> Kalman Pair (SR {sim.sharpeK.toFixed(2)})
            </span>
            <span className="legend-item">
              <span className="legend-line" style={{ background: 'var(--chart-5)' }} /> Static OLS Pair (SR {sim.sharpeO.toFixed(2)})
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${pnlSvg.W} ${pnlSvg.H}`} className="chart-svg">
          {[0, 0.33, 0.66, 1].map((f) => {
            const v = pnlSvg.minP + f * (pnlSvg.maxP - pnlSvg.minP);
            const y = pnlSvg.yScale(v);
            return (
              <g key={f}>
                <line x1={pnlSvg.pad.l} x2={pnlSvg.W - pnlSvg.pad.r} y1={y} y2={y} className="chart-grid-line" />
                <text x={pnlSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                  {(v * 100).toFixed(1)}%
                </text>
              </g>
            );
          })}
          <line
            x1={pnlSvg.pad.l}
            x2={pnlSvg.W - pnlSvg.pad.r}
            y1={pnlSvg.yScale(0)}
            y2={pnlSvg.yScale(0)}
            className="chart-axis-line"
          />
          <polyline fill="none" stroke="var(--chart-5)" strokeWidth={1.8} strokeOpacity={0.85} points={pnlSvg.oPoly} />
          <polyline fill="none" stroke="var(--chart-3)" strokeWidth={2.2} points={pnlSvg.kPoly} />
        </svg>
      </div>
    </div>
  );
}
