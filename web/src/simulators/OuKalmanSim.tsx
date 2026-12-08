import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createRng, randn } from '../utils/seededRandom';
import { maxDrawdownFromCumReturns, sharpeRatio, std } from '../utils/stats';

const JUMP_STEP = 250;
const JUMP_SIZE = 0.08;

function updatePairPosition(pos: number, z: number, zEntry: number, zExit: number): number {
  if (z > zEntry) return -1;
  if (z < -zEntry) return 1;
  if (pos === 1 && z >= -zExit) return 0;
  if (pos === -1 && z <= zExit) return 0;
  return pos;
}

export function OuKalmanSim() {
  const [kappa, setKappa] = useState(0.2);
  const [betaDrift, setBetaDrift] = useState(0.0025);
  const [logQ, setLogQ] = useState(-5.4); // Q_beta = 10^logQ (~4.0e-6)
  const [zEntry, setZEntry] = useState(1.5);
  const [costBps, setCostBps] = useState(4);
  const [includeJump, setIncludeJump] = useState(false);
  const [seed, setSeed] = useState(77);

  const qNoise = Math.pow(10, logQ);

  const sim = useMemo(() => {
    const rng = createRng(seed);
    const T = 460;
    const calWindow = 120;
    const sigmaX = 0.015;
    const sigmaS = 0.02;
    const phi = Math.exp(-kappa);
    const ouInnovStd = sigmaS * Math.sqrt((1 - phi * phi) / Math.max(2 * kappa, 1e-8));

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
      const regimeBump = includeJump && t === JUMP_STEP ? JUMP_SIZE : 0;
      trueBeta[t] = trueBeta[t - 1] + betaDrift * randn(rng) + regimeBump;
      // Exact discrete-time OU transition (dt = 1 day): s_t = e^{-kappa} s_{t-1} + eta_t
      spread[t] = phi * spread[t - 1] + ouInnovStd * randn(rng);
      logY[t] = 0.2 + trueBeta[t] * logX[t] + spread[t];
    }

    // 1. Static OLS fitted strictly on calibration window [0, calWindow)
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
    for (let t = 0; t < T; t++) {
      olsResiduals[t] = logY[t] - (olsAlpha + olsBeta * logX[t]);
      if (t < calWindow) olsResSum += olsResiduals[t];
    }
    const olsResMean = olsResSum / calWindow;
    const olsResStd = Math.max(std(olsResiduals.slice(0, calWindow), 1), 1e-6);
    const olsZ = olsResiduals.map((e) => (e - olsResMean) / olsResStd);

    // 2. Strictly causal online 2D Kalman Filter: state = [alpha, beta]^T, H_t = [1, logX[t]]
    // Neutral prior with diffuse diagonal covariance (zero look-ahead on [0, calWindow))
    let aHat = 0;
    let bHat = 1;
    let p00 = 0.25;
    let p01 = 0;
    let p11 = 0.5;
    const R = sigmaS * sigmaS * 1.4;
    const qAlpha = qNoise * 0.05;
    const qBeta = qNoise;

    const kalmanBeta = new Array<number>(T);
    const kalmanZ = new Array<number>(T);

    for (let t = 0; t < T; t++) {
      // Predict covariance: P_{t|t-1} = P_{t-1|t-1} + Q
      p00 += qAlpha;
      p11 += qBeta;

      const x = logX[t];
      const yPred = aHat + bHat * x;
      const innov = logY[t] - yPred;

      // Innovation variance: S = H P H^T + R
      const S = p00 + 2 * x * p01 + x * x * p11 + R;
      kalmanZ[t] = innov / Math.sqrt(Math.max(S, 1e-12));

      // Kalman Gain: K = P H^T / S
      const k0 = (p00 + p01 * x) / S;
      const k1 = (p01 + p11 * x) / S;

      // Posterior state update
      aHat += k0 * innov;
      bHat += k1 * innov;
      kalmanBeta[t] = bHat;

      // Numerically stable symmetric Joseph-form covariance update:
      // P = (I - K H) P (I - K H)^T + K R K^T
      const a00 = 1 - k0;
      const a01 = -k0 * x;
      const a10 = -k1;
      const a11 = 1 - k1 * x;

      const ap00 = a00 * p00 + a01 * p01;
      const ap01 = a00 * p01 + a01 * p11;
      const ap10 = a10 * p00 + a11 * p01;
      const ap11 = a10 * p01 + a11 * p11;

      const np00 = ap00 * a00 + ap01 * a01 + R * k0 * k0;
      const np01 = ap00 * a10 + ap01 * a11 + R * k0 * k1;
      const np10 = ap10 * a00 + ap11 * a01 + R * k1 * k0;
      const np11 = ap10 * a10 + ap11 * a11 + R * k1 * k1;

      p00 = Math.max(np00, 0);
      p01 = 0.5 * (np01 + np10);
      p11 = Math.max(np11, 0);
    }

    // 3. Strictly causal OOS Pair Trading Simulation (t >= calWindow)
    const zExit = 0.25;
    const tc = costBps / 10000;
    const oosLen = T - calWindow;
    const kalmanRet: number[] = [];
    const olsRet: number[] = [];
    const kalmanCum: number[] = [];
    const olsCum: number[] = [];

    let posK = 0;
    let posO = 0;
    let wYk = 0;
    let wXk = 0;
    let wYo = 0;
    let wXo = 0;
    let eqK = 1;
    let eqO = 1;
    let tradesK = 0;

    for (let t = calWindow; t < T; t++) {
      const dY = logY[t] - logY[t - 1];
      const dX = logX[t] - logX[t - 1];

      // Realize P&L from previous day's leg weights (zero look-ahead)
      const rK = wYk * dY + wXk * dX;
      const rO = wYo * dY + wXo * dX;

      // Signal update at t with zero-crossing exit and opposite-band flip
      const nextPosK = updatePairPosition(posK, kalmanZ[t], zEntry, zExit);
      const nextPosO = updatePairPosition(posO, olsZ[t], zEntry, zExit);

      // Unit-gross leg weights at close t (includes incremental beta-drift rebalancing)
      const denomK = 1 + Math.abs(kalmanBeta[t]);
      const nextWYk = nextPosK / denomK;
      const nextWXk = (-nextPosK * kalmanBeta[t]) / denomK;

      const denomO = 1 + Math.abs(olsBeta);
      const nextWYo = nextPosO / denomO;
      const nextWXo = (-nextPosO * olsBeta) / denomO;

      const costK = (Math.abs(nextWYk - wYk) + Math.abs(nextWXk - wXk)) * tc;
      const costO = (Math.abs(nextWYo - wYo) + Math.abs(nextWXo - wXo)) * tc;
      if (nextPosK !== posK) tradesK++;

      const netK = rK - costK;
      const netO = rO - costO;
      kalmanRet.push(netK);
      olsRet.push(netO);
      eqK *= 1 + netK;
      eqO *= 1 + netO;
      kalmanCum.push(eqK - 1);
      olsCum.push(eqO - 1);

      posK = nextPosK;
      posO = nextPosO;
      wYk = nextWYk;
      wXk = nextWXk;
      wYo = nextWYo;
      wXo = nextWXo;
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
  }, [kappa, betaDrift, qNoise, zEntry, costBps, includeJump, seed]);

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
            <span>OU Mean Reversion (κ)</span>
            <span className="control-value tabular-nums">{kappa.toFixed(2)} d⁻¹</span>
          </div>
          <input
            type="range"
            min={0.03}
            max={0.4}
            step={0.01}
            value={kappa}
            onChange={(e) => setKappa(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>True β Drift Vol (σ_β)</span>
            <span className="control-value tabular-nums">{betaDrift.toFixed(4)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.012}
            step={0.0005}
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
            min={-6.5}
            max={-3.5}
            step={0.1}
            value={logQ}
            onChange={(e) => setLogQ(parseFloat(e.target.value))}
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

        <div className="control-group" style={{ justifyContent: 'space-between', gap: 8 }}>
          <button
            type="button"
            role="switch"
            aria-checked={includeJump}
            className="toggle-switch"
            style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }}
            onClick={() => setIncludeJump((v) => !v)}
          >
            <span className={`toggle-pill ${includeJump ? 'on' : ''}`}>
              <span className="toggle-knob" />
            </span>
            <span>Regime Jump at t={JUMP_STEP} (+{JUMP_SIZE.toFixed(2)})</span>
          </button>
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
          <div className="metric-sub">Half-life: {(Math.LN2 / Math.max(kappa, 1e-6)).toFixed(1)} days</div>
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
            {includeJump && (
              <g>
                <line
                  x1={betaSvg.xScale(JUMP_STEP)}
                  x2={betaSvg.xScale(JUMP_STEP)}
                  y1={betaSvg.pad.t}
                  y2={betaSvg.pad.t + betaSvg.ph}
                  stroke="var(--chart-5)"
                  strokeDasharray="2 3"
                  strokeOpacity={0.85}
                />
                <text
                  x={betaSvg.xScale(JUMP_STEP) + 4}
                  y={betaSvg.pad.t + betaSvg.ph - 5}
                  fill="var(--chart-5)"
                  className="chart-axis-text"
                >
                  +{JUMP_SIZE.toFixed(2)} jump
                </text>
              </g>
            )}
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
          {includeJump && JUMP_STEP >= sim.calWindow && (
            <g>
              <line
                x1={pnlSvg.xScale(JUMP_STEP - sim.calWindow)}
                x2={pnlSvg.xScale(JUMP_STEP - sim.calWindow)}
                y1={pnlSvg.pad.t}
                y2={pnlSvg.pad.t + pnlSvg.ph}
                stroke="var(--chart-5)"
                strokeDasharray="2 3"
                strokeOpacity={0.75}
              />
              <text
                x={pnlSvg.xScale(JUMP_STEP - sim.calWindow) + 4}
                y={pnlSvg.pad.t + 11}
                fill="var(--chart-5)"
                className="chart-axis-text"
              >
                β jump (t={JUMP_STEP})
              </text>
            </g>
          )}
          <polyline fill="none" stroke="var(--chart-5)" strokeWidth={1.8} strokeOpacity={0.85} points={pnlSvg.oPoly} />
          <polyline fill="none" stroke="var(--chart-3)" strokeWidth={2.2} points={pnlSvg.kPoly} />
        </svg>
      </div>
    </div>
  );
}
