import { useMemo, useState } from 'react';

function almgrenChrissMetrics(params: {
  X: number;
  T: number;
  sigma: number;
  eta: number;
  gamma: number;
  lambda: number;
  S0: number;
}) {
  const { X, T, sigma, eta, gamma, lambda, S0 } = params;
  // Convert sigma (daily fractional vol) to $/share/sqrt(day)
  const sigDollar = sigma * S0;
  // eta, gamma are scaled relative to order size & price so bps impacts are realistic
  const etaScaled = (eta * S0) / 1e6;
  const gammaScaled = (gamma * S0) / 1e6;

  const kappa = Math.sqrt(Math.max((lambda * sigDollar * sigDollar) / Math.max(etaScaled, 1e-12), 0));
  const kT = kappa * T;

  let tempImpactDollar: number;
  let varDollar: number;

  if (kT < 1e-2) {
    // High-order Taylor expansion around TWAP limit u = kappa * T -> 0 (avoids 0/0 cancellation)
    const u2 = kT * kT;
    const u4 = u2 * u2;
    const u6 = u4 * u2;
    tempImpactDollar = ((etaScaled * X * X) / T) * (1 + u4 / 45 - (4 * u6) / 945);
    varDollar = ((sigDollar * sigDollar * X * X * T) / 3) * (1 - (2 * u2) / 15 + (2 * u4) / 105);
  } else {
    // Overflow-safe exponential identity valid for arbitrarily large kappa * T
    const e2 = Math.exp(-2 * kT);
    const oneMinusE2 = -Math.expm1(-2 * kT);
    const denom = oneMinusE2 * oneMinusE2;
    const halfOneMinusE4 = 0.5 * oneMinusE2 * (1 + e2);
    const tempFactor = (halfOneMinusE4 + 2 * kT * e2) / denom;
    const varFactor = Math.max(0, halfOneMinusE4 - 2 * kT * e2) / denom;
    tempImpactDollar = etaScaled * X * X * kappa * tempFactor;
    varDollar = (sigDollar * sigDollar * X * X * varFactor) / kappa;
  }

  const permImpactDollar = 0.5 * gammaScaled * X * X;
  const expectedISDollar = permImpactDollar + tempImpactDollar;
  const notional = X * S0;

  return {
    kappa,
    expectedISBps: (expectedISDollar / notional) * 10000,
    stdISBps: (Math.sqrt(Math.max(varDollar, 0)) / notional) * 10000,
    permBps: (permImpactDollar / notional) * 10000,
    tempBps: (tempImpactDollar / notional) * 10000,
  };
}

export function AlmgrenChrissSim() {
  const [logLambda, setLogLambda] = useState(-5.6); // lambda = 10^logLambda
  const [sigmaPct, setSigmaPct] = useState(2.2); // daily vol %
  const [eta, setEta] = useState(0.06); // temporary impact coeff
  const [gamma, setGamma] = useState(0.025); // permanent impact coeff
  const [orderK, setOrderK] = useState(150); // order size in thousands of shares
  const [horizonT, setHorizonT] = useState(5); // execution days

  const S0 = 100;
  const X = orderK * 1000;
  const sigma = sigmaPct / 100;
  const lambda = Math.pow(10, logLambda);

  const sim = useMemo(() => {
    const active = almgrenChrissMetrics({ X, T: horizonT, sigma, eta, gamma, lambda, S0 });
    const twap = almgrenChrissMetrics({ X, T: horizonT, sigma, eta, gamma, lambda: 0, S0 });

    // Trajectory curves
    const nPts = 60;
    const kT = active.kappa * horizonT;
    const invNorm: number[] = [];
    const twapNorm: number[] = [];
    const rateNorm: number[] = [];

    const denomTraj = kT >= 1e-2 ? -Math.expm1(-2 * kT) : 1;
    for (let i = 0; i <= nPts; i++) {
      const t = (i / nPts) * horizonT;
      const frac = 1 - t / horizonT;
      twapNorm.push(frac);
      if (i === nPts) {
        invNorm.push(0);
        if (kT < 1e-2) {
          rateNorm.push(1 - (kT * kT) / 6);
        } else {
          rateNorm.push((2 * kT * Math.exp(-kT)) / denomTraj);
        }
      } else if (kT < 1e-2) {
        const u2 = kT * kT;
        invNorm.push(frac * (1 - (u2 / 6) * (1 - frac * frac)));
        rateNorm.push(1 + (u2 / 6) * (3 * frac * frac - 1)); // relative to TWAP rate X/T
      } else {
        // Overflow-safe: sinh(k(T-t))/sinh(kT) = exp(-kt) * (1 - exp(-2k(T-t))) / (1 - exp(-2kT))
        const expMinusKt = Math.exp(-active.kappa * t);
        const rem = horizonT - t;
        const oneMinusExpRem = -Math.expm1(-2 * active.kappa * rem);
        const onePlusExpRem = 1 + Math.exp(-2 * active.kappa * rem);
        invNorm.push((expMinusKt * oneMinusExpRem) / denomTraj);
        rateNorm.push((kT * expMinusKt * onePlusExpRem) / denomTraj);
      }
    }

    // Exact overflow-safe half-life: time t* where x(t*) = 0.5 X
    let halfLife: number;
    if (kT < 1e-2) {
      halfLife = horizonT * 0.5 * (1 - (kT * kT) / 8);
    } else {
      const e2 = Math.exp(-2 * kT);
      const qHalf = 0.25 * -Math.expm1(-2 * kT);
      const ratio = qHalf + Math.sqrt(qHalf * qHalf + e2);
      halfLife = Math.max(0, Math.min(horizonT, -Math.log(ratio) / active.kappa));
    }

    // Efficient frontier sweep across log10(lambda) in [-8, -3.6]
    const frontier: { logL: number; expBps: number; stdBps: number }[] = [];
    for (let i = 0; i <= 44; i++) {
      const ll = -8.0 + (i / 44) * 4.4;
      const m = almgrenChrissMetrics({
        X,
        T: horizonT,
        sigma,
        eta,
        gamma,
        lambda: Math.pow(10, ll),
        S0,
      });
      frontier.push({ logL: ll, expBps: m.expectedISBps, stdBps: m.stdISBps });
    }

    const riskReductionPct =
      ((twap.stdISBps - active.stdISBps) / Math.max(twap.stdISBps, 1e-6)) * 100;

    return {
      active,
      twap,
      invNorm,
      twapNorm,
      rateNorm,
      halfLife,
      frontier,
      riskReductionPct,
    };
  }, [X, horizonT, sigma, eta, gamma, lambda]);

  // SVG 1: Inventory x(t)/X and Trading Rate v(t) vs TWAP
  const trajSvg = useMemo(() => {
    const W = 450;
    const H = 230;
    const pad = { l: 44, r: 44, t: 16, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const maxRate = Math.max(2.2, ...sim.rateNorm) * 1.08;
    const n = sim.invNorm.length;
    const xScale = (i: number) => pad.l + (i / (n - 1)) * pw;
    const yInv = (v: number) => pad.t + (1 - v) * ph;
    const yRate = (v: number) => pad.t + (1 - v / maxRate) * ph;

    const invPoly = sim.invNorm.map((v, i) => `${xScale(i).toFixed(1)},${yInv(v).toFixed(1)}`).join(' ');
    const twapPoly = sim.twapNorm.map((v, i) => `${xScale(i).toFixed(1)},${yInv(v).toFixed(1)}`).join(' ');
    const ratePoly = sim.rateNorm.map((v, i) => `${xScale(i).toFixed(1)},${yRate(v).toFixed(1)}`).join(' ');

    return { W, H, pad, pw, ph, maxRate, xScale, yInv, yRate, invPoly, twapPoly, ratePoly };
  }, [sim]);

  // SVG 2: Execution Efficient Frontier (E[IS] vs Std[IS])
  const efSvg = useMemo(() => {
    const W = 450;
    const H = 230;
    const pad = { l: 50, r: 18, t: 16, b: 34 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const finiteFrontier = sim.frontier.filter(
      (p) => Number.isFinite(p.expBps) && Number.isFinite(p.stdBps)
    );
    const finiteStdMax = finiteFrontier.reduce((m, p) => Math.max(m, p.stdBps), 0);
    const finiteExpMax = finiteFrontier.reduce((m, p) => Math.max(m, p.expBps), 0);
    const twapStd = Number.isFinite(sim.twap.stdISBps) ? sim.twap.stdISBps : 0;
    const twapExp = Number.isFinite(sim.twap.expectedISBps) ? sim.twap.expectedISBps : 0;
    const activeExp = Number.isFinite(sim.active.expectedISBps) ? sim.active.expectedISBps : 0;

    const xMin = 0;
    const xMax = Math.max(twapStd * 1.12, finiteStdMax * 1.05, 10);
    const yMin = Math.max(0, twapExp * 0.8);
    const yMax = Math.max(activeExp * 1.25, finiteExpMax * 1.05, yMin + 5);

    const xScale = (s: number) => pad.l + ((s - xMin) / Math.max(xMax - xMin, 1e-6)) * pw;
    const yScale = (e: number) => pad.t + ((yMax - e) / Math.max(yMax - yMin, 1)) * ph;

    const poly = finiteFrontier
      .filter((p) => p.expBps <= yMax)
      .map((p) => `${xScale(p.stdBps).toFixed(1)},${yScale(p.expBps).toFixed(1)}`)
      .join(' ');

    return { W, H, pad, pw, ph, xMin, xMax, yMin, yMax, xScale, yScale, poly };
  }, [sim]);

  return (
    <div>
      <div className="sim-controls-grid">
        <div className="control-group">
          <div className="control-label-row">
            <span>Risk Aversion (λ)</span>
            <span className="control-value tabular-nums">{lambda.toExponential(1)}</span>
          </div>
          <input
            type="range"
            min={-7.5}
            max={-4.0}
            step={0.1}
            value={logLambda}
            onChange={(e) => setLogLambda(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Daily Volatility (σ)</span>
            <span className="control-value tabular-nums">{sigmaPct.toFixed(1)}%</span>
          </div>
          <input
            type="range"
            min={0.8}
            max={5.0}
            step={0.1}
            value={sigmaPct}
            onChange={(e) => setSigmaPct(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Temp. Impact (η)</span>
            <span className="control-value tabular-nums">{eta.toFixed(3)}</span>
          </div>
          <input
            type="range"
            min={0.01}
            max={0.2}
            step={0.005}
            value={eta}
            onChange={(e) => setEta(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Perm. Impact (γ)</span>
            <span className="control-value tabular-nums">{gamma.toFixed(3)}</span>
          </div>
          <input
            type="range"
            min={0.005}
            max={0.1}
            step={0.005}
            value={gamma}
            onChange={(e) => setGamma(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Parent Order (X)</span>
            <span className="control-value tabular-nums">{orderK}k shs</span>
          </div>
          <input
            type="range"
            min={25}
            max={500}
            step={25}
            value={orderK}
            onChange={(e) => setOrderK(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Horizon (T)</span>
            <span className="control-value tabular-nums">{horizonT} days</span>
          </div>
          <input
            type="range"
            min={1}
            max={10}
            step={1}
            value={horizonT}
            onChange={(e) => setHorizonT(parseInt(e.target.value, 10))}
          />
        </div>
      </div>

      {/* Telemetry */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Urgency Parameter κ</div>
          <div className="metric-value tabular-nums text-cyan">{sim.active.kappa.toFixed(3)} d⁻¹</div>
          <div className="metric-sub">50% liquidation in {sim.halfLife.toFixed(2)}d (TWAP: {(horizonT / 2).toFixed(2)}d)</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Expected Shortfall E[IS]</div>
          <div className="metric-value tabular-nums text-amber">{sim.active.expectedISBps.toFixed(1)} bps</div>
          <div className="metric-sub">
            Perm {sim.active.permBps.toFixed(1)} + Temp {sim.active.tempBps.toFixed(1)} bps
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Timing Risk √Var[IS]</div>
          <div className="metric-value tabular-nums text-emerald">{sim.active.stdISBps.toFixed(1)} bps</div>
          <div className="metric-sub">vs TWAP Risk: {sim.twap.stdISBps.toFixed(1)} bps</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Risk Reduction vs TWAP</div>
          <div className="metric-value tabular-nums text-primary-accent">
            {sim.riskReductionPct.toFixed(1)}%
          </div>
          <div className="metric-sub">
            Extra impact: +{(sim.active.expectedISBps - sim.twap.expectedISBps).toFixed(1)} bps
          </div>
        </div>
      </div>

      <div className="charts-grid-2">
        {/* Trajectory & Trading Rate */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Optimal Inventory x(t)/X &amp; Trading Rate v(t)</span>
            <div className="chart-legend">
              <span className="legend-item"><span className="legend-line" style={{ background: 'var(--chart-2)' }} /> x(t)/X</span>
              <span className="legend-item"><span className="legend-line" style={{ background: 'var(--text-muted)' }} /> TWAP</span>
              <span className="legend-item"><span className="legend-line" style={{ background: 'var(--chart-4)' }} /> Rate v(t)/(X/T)</span>
            </div>
          </div>
          <svg viewBox={`0 0 ${trajSvg.W} ${trajSvg.H}`} className="chart-svg">
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const y = trajSvg.yInv(f);
              const rVal = f * trajSvg.maxRate;
              return (
                <g key={f}>
                  <line x1={trajSvg.pad.l} x2={trajSvg.W - trajSvg.pad.r} y1={y} y2={y} className="chart-grid-line" />
                  <text x={trajSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {(f * 100).toFixed(0)}%
                  </text>
                  <text x={trajSvg.W - trajSvg.pad.r + 6} y={y + 3} textAnchor="start" className="chart-axis-text">
                    {rVal.toFixed(1)}×
                  </text>
                </g>
              );
            })}
            <polyline fill="none" stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="4 3" points={trajSvg.twapPoly} />
            <polyline fill="none" stroke="var(--chart-2)" strokeWidth={2.4} points={trajSvg.invPoly} />
            <polyline fill="none" stroke="var(--chart-4)" strokeWidth={1.8} points={trajSvg.ratePoly} />
            <text x={trajSvg.pad.l} y={trajSvg.H - 10} className="chart-axis-text">t = 0</text>
            <text x={trajSvg.W - trajSvg.pad.r} y={trajSvg.H - 10} textAnchor="end" className="chart-axis-text">
              t = {horizonT}d
            </text>
          </svg>
        </div>

        {/* Execution Efficient Frontier */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Execution Efficient Frontier: E[IS] vs. √Var[IS]</span>
            <div className="chart-legend">
              <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--chart-3)' }} /> Active λ</span>
              <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--chart-4)' }} /> TWAP (λ=0)</span>
            </div>
          </div>
          <svg viewBox={`0 0 ${efSvg.W} ${efSvg.H}`} className="chart-svg">
            {[0, 0.33, 0.66, 1].map((f) => {
              const v = efSvg.yMin + f * (efSvg.yMax - efSvg.yMin);
              const y = efSvg.yScale(v);
              return (
                <g key={f}>
                  <line x1={efSvg.pad.l} x2={efSvg.W - efSvg.pad.r} y1={y} y2={y} className="chart-grid-line" />
                  <text x={efSvg.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {v.toFixed(0)}bp
                  </text>
                </g>
              );
            })}
            {[0, 0.33, 0.66, 1].map((f) => {
              const s = efSvg.xMin + f * (efSvg.xMax - efSvg.xMin);
              const x = efSvg.xScale(s);
              return (
                <text key={f} x={x} y={efSvg.H - 10} textAnchor="middle" className="chart-axis-text">
                  {s.toFixed(0)}bp
                </text>
              );
            })}
            <polyline fill="none" stroke="var(--chart-1)" strokeWidth={2.3} points={efSvg.poly} />
            {/* TWAP point */}
            <circle
              cx={efSvg.xScale(sim.twap.stdISBps)}
              cy={efSvg.yScale(sim.twap.expectedISBps)}
              r={5}
              fill="var(--chart-4)"
            >
              <title>{`TWAP: E[IS]=${sim.twap.expectedISBps.toFixed(1)}bp, Std=${sim.twap.stdISBps.toFixed(1)}bp`}</title>
            </circle>
            {/* Active lambda crosshair */}
            <circle
              cx={efSvg.xScale(sim.active.stdISBps)}
              cy={efSvg.yScale(sim.active.expectedISBps)}
              r={6.5}
              fill="var(--chart-3)"
              stroke="#ffffff"
              strokeWidth={1.8}
            >
              <title>{`Active λ=${lambda.toExponential(1)}: E[IS]=${sim.active.expectedISBps.toFixed(1)}bp, Std=${sim.active.stdISBps.toFixed(1)}bp`}</title>
            </circle>
            <text x={efSvg.pad.l + efSvg.pw / 2} y={efSvg.H - 0} textAnchor="middle" className="chart-axis-text">
              Timing Risk √Var[IS] (bps)
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
