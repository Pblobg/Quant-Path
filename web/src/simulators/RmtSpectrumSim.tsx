import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createRng, randn } from '../utils/seededRandom';
import {
  jacobiEigen,
  reconstructSymmetric,
  sampleCorrelationMatrix,
  solveLinearSystem,
} from '../utils/jacobiEigen';

function computeMinVarWeights(cov: number[][]): number[] {
  const n = cov.length;
  const ones = new Array<number>(n).fill(1);
  // Add tiny diagonal stabilizer only if numerically singular
  const stabilized = cov.map((row, i) =>
    row.map((v, j) => (i === j ? v + 1e-8 : v))
  );
  const rawW = solveLinearSystem(stabilized, ones);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += rawW[i];
  const denom = Math.abs(sum) < 1e-10 ? 1 : sum;
  return rawW.map((w) => w / denom);
}

function portfolioOosAnnVol(weights: number[], oosReturnsByAsset: number[][]): number {
  const n = weights.length;
  const T = oosReturnsByAsset[0].length;
  let sum = 0;
  const portR = new Array<number>(T);
  for (let t = 0; t < T; t++) {
    let r = 0;
    for (let i = 0; i < n; i++) r += weights[i] * oosReturnsByAsset[i][t];
    portR[t] = r;
    sum += r;
  }
  const m = sum / T;
  let v = 0;
  for (let t = 0; t < T; t++) {
    const d = portR[t] - m;
    v += d * d;
  }
  return Math.sqrt((v / Math.max(T - 1, 1)) * 252);
}

export function RmtSpectrumSim() {
  const [nAssets, setNAssets] = useState(40);
  const [nDays, setNDays] = useState(120);
  const [nFactors, setNFactors] = useState(3);
  const [factorStrength, setFactorStrength] = useState(0.85);
  const [seed, setSeed] = useState(2025);

  const effectiveDays = Math.max(nDays, nAssets + 10);

  const sim = useMemo(() => {
    const rng = createRng(seed);
    const oosDays = 250;
    const totalDays = effectiveDays + oosDays;

    // Generate full-rank K factor loadings B (N x K):
    // k = 0: all-positive market mode; k = 1..K-1: sector/style contrast modes
    // orthogonalized via modified Gram-Schmidt so all K modes span distinct eigen-directions.
    const cols: number[][] = [];
    for (let k = 0; k < nFactors; k++) {
      const col = new Array<number>(nAssets);
      if (k === 0) {
        for (let i = 0; i < nAssets; i++) {
          col[i] = factorStrength * (0.65 + 0.35 * rng());
        }
      } else {
        // Assign assets across K balanced sectors so K-1 contrasts are linearly independent of market
        for (let i = 0; i < nAssets; i++) {
          const sector = i % nFactors;
          const base = sector === k ? 1 : sector === 0 ? -1 / Math.max(nFactors - 1, 1) : 0;
          col[i] = base + 0.12 * randn(rng);
        }
        // Modified Gram-Schmidt orthogonalization against prior columns
        for (let prev = 0; prev < cols.length; prev++) {
          const pCol = cols[prev];
          let dot = 0;
          let pNorm2 = 0;
          for (let i = 0; i < nAssets; i++) {
            dot += col[i] * pCol[i];
            pNorm2 += pCol[i] * pCol[i];
          }
          const proj = dot / Math.max(pNorm2, 1e-12);
          for (let i = 0; i < nAssets; i++) col[i] -= proj * pCol[i];
        }
        // Rescale to distinct sector-mode RMS amplitude (slightly tiered below market mode)
        let norm2 = 0;
        for (let i = 0; i < nAssets; i++) norm2 += col[i] * col[i];
        const tier = 0.62 - 0.04 * (k - 1);
        const targetNorm = factorStrength * tier * Math.sqrt(nAssets);
        const scale = targetNorm / Math.sqrt(Math.max(norm2, 1e-12));
        for (let i = 0; i < nAssets; i++) col[i] *= scale;
      }
      cols.push(col);
    }
    const loadings: number[][] = Array.from({ length: nAssets }, (_, i) =>
      Array.from({ length: nFactors }, (_, k) => cols[k][i])
    );

    const idioVols = Array.from({ length: nAssets }, () => 0.011 + 0.008 * rng());

    // Generate latent factor returns (K x totalDays)
    const factorRets: number[][] = Array.from({ length: nFactors }, () =>
      Array.from({ length: totalDays }, () => 0.01 * randn(rng))
    );

    // Asset returns split into IS [0..effectiveDays) and OOS [effectiveDays..totalDays)
    const isReturns: number[][] = Array.from({ length: nAssets }, () => new Array<number>(effectiveDays));
    const oosReturns: number[][] = Array.from({ length: nAssets }, () => new Array<number>(oosDays));

    for (let i = 0; i < nAssets; i++) {
      for (let t = 0; t < totalDays; t++) {
        let r = idioVols[i] * randn(rng);
        for (let k = 0; k < nFactors; k++) {
          r += loadings[i][k] * factorRets[k][t];
        }
        if (t < effectiveDays) isReturns[i][t] = r;
        else oosReturns[i][t - effectiveDays] = r;
      }
    }

    const { corr, stds } = sampleCorrelationMatrix(isReturns);
    const { eigenvalues, eigenvectors } = jacobiEigen(corr, 55, 1e-9);

    const q = nAssets / effectiveDays;
    // Standard MP edge (with bulk variance sigma^2 adjusted by signal modes iteratively once)
    const roughLambdaPlus = Math.pow(1 + Math.sqrt(q), 2);
    const signalSum = eigenvalues
      .filter((l) => l > roughLambdaPlus)
      .reduce((acc, v) => acc + v, 0);
    const nSignalRough = eigenvalues.filter((l) => l > roughLambdaPlus).length;
    const sigma2Bulk = Math.max(0.25, (nAssets - signalSum) / Math.max(nAssets - nSignalRough, 1));
    const lambdaPlus = sigma2Bulk * Math.pow(1 + Math.sqrt(q), 2);
    const lambdaMinus = sigma2Bulk * Math.pow(Math.max(0, 1 - Math.sqrt(q)), 2);

    // Clip bulk eigenvalues (<= lambdaPlus) to their trace-preserving average
    const bulkIdx: number[] = [];
    let bulkSum = 0;
    eigenvalues.forEach((l, idx) => {
      if (l <= lambdaPlus) {
        bulkIdx.push(idx);
        bulkSum += l;
      }
    });
    const bulkMean = bulkIdx.length > 0 ? Math.max(bulkSum / bulkIdx.length, 1e-4) : 1;
    const clippedEigenvalues = eigenvalues.map((l) => (l <= lambdaPlus ? bulkMean : l));

    const rmtCorr = reconstructSymmetric(clippedEigenvalues, eigenvectors, true);

    // Build Raw and RMT covariance matrices
    const rawCov: number[][] = Array.from({ length: nAssets }, (_, i) =>
      Array.from({ length: nAssets }, (_, j) => corr[i][j] * stds[i] * stds[j])
    );
    const rmtCov: number[][] = Array.from({ length: nAssets }, (_, i) =>
      Array.from({ length: nAssets }, (_, j) => rmtCorr[i][j] * stds[i] * stds[j])
    );

    const wRaw = computeMinVarWeights(rawCov);
    const wRmt = computeMinVarWeights(rmtCov);
    const oosVolRaw = portfolioOosAnnVol(wRaw, oosReturns);
    const oosVolRmt = portfolioOosAnnVol(wRmt, oosReturns);

    const minRawEig = Math.max(eigenvalues[eigenvalues.length - 1], 1e-5);
    const minClipEig = Math.max(clippedEigenvalues[clippedEigenvalues.length - 1], 1e-5);
    const condRaw = eigenvalues[0] / minRawEig;
    const condRmt = clippedEigenvalues[0] / minClipEig;

    return {
      q,
      sigma2Bulk,
      lambdaPlus,
      lambdaMinus,
      eigenvalues,
      clippedEigenvalues,
      nSignalModes: eigenvalues.filter((l) => l > lambdaPlus).length,
      condRaw,
      condRmt,
      oosVolRaw,
      oosVolRmt,
    };
  }, [nAssets, effectiveDays, nFactors, factorStrength, seed]);

  // Chart 1: Bulk eigenvalue histogram + Marchenko-Pastur analytical curve
  const mpPlot = useMemo(() => {
    const W = 450;
    const H = 230;
    const pad = { l: 44, r: 16, t: 18, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const xMax = Math.max(sim.lambdaPlus * 1.65, 3.2);
    const nBins = 26;
    const binW = xMax / nBins;
    const counts = new Array<number>(nBins).fill(0);
    const bulkTotal = sim.eigenvalues.filter((l) => l <= xMax).length;

    sim.eigenvalues.forEach((l) => {
      if (l >= 0 && l <= xMax) {
        const idx = Math.min(nBins - 1, Math.floor(l / binW));
        counts[idx]++;
      }
    });
    const densities = counts.map((c) => c / Math.max(bulkTotal * binW, 1e-9));

    // Analytical MP density curve
    const mpPoints: { x: number; y: number }[] = [];
    const steps = 160;
    let maxMp = 0.5;
    for (let i = 0; i <= steps; i++) {
      const lam = sim.lambdaMinus + (i / steps) * (sim.lambdaPlus - sim.lambdaMinus);
      if (lam <= 1e-4) continue;
      const rad = Math.max(0, (sim.lambdaPlus - lam) * (lam - sim.lambdaMinus));
      const rho = Math.sqrt(rad) / (2 * Math.PI * sim.sigma2Bulk * sim.q * lam);
      if (Number.isFinite(rho)) {
        mpPoints.push({ x: lam, y: rho });
        if (rho > maxMp) maxMp = rho;
      }
    }
    const yMax = Math.min(4.5, Math.max(maxMp, ...densities) * 1.15);

    const xScale = (v: number) => pad.l + (v / xMax) * pw;
    const yScale = (v: number) => pad.t + ph * (1 - Math.min(v, yMax) / yMax);

    const mpPoly = mpPoints.map((p) => `${xScale(p.x).toFixed(1)},${yScale(p.y).toFixed(1)}`).join(' ');

    return { W, H, pad, pw, ph, xMax, yMax, binW, densities, xScale, yScale, mpPoly };
  }, [sim]);

  // Chart 2: Scree Spectrum (Raw vs RMT Clipped)
  const screePlot = useMemo(() => {
    const W = 450;
    const H = 230;
    const pad = { l: 44, r: 16, t: 18, b: 32 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;

    const maxLam = Math.max(...sim.eigenvalues, sim.lambdaPlus) * 1.08;
    const xScale = (idx: number) => pad.l + (idx / Math.max(sim.eigenvalues.length - 1, 1)) * pw;
    const yScale = (v: number) => pad.t + ph * (1 - v / maxLam);

    const rawPoly = sim.eigenvalues
      .map((l, i) => `${xScale(i).toFixed(1)},${yScale(l).toFixed(1)}`)
      .join(' ');
    const clipPoly = sim.clippedEigenvalues
      .map((l, i) => `${xScale(i).toFixed(1)},${yScale(l).toFixed(1)}`)
      .join(' ');

    return { W, H, pad, pw, ph, maxLam, xScale, yScale, rawPoly, clipPoly };
  }, [sim]);

  return (
    <div>
      <div className="sim-controls-grid">
        <div className="control-group">
          <div className="control-label-row">
            <span>Universe Size (N Assets)</span>
            <span className="control-value tabular-nums">{nAssets}</span>
          </div>
          <input
            type="range"
            min={15}
            max={60}
            step={5}
            value={nAssets}
            onChange={(e) => {
              const nextN = parseInt(e.target.value, 10);
              setNAssets(nextN);
              setNDays((prev) => Math.max(prev, nextN + 10));
            }}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Lookback Window (T Days)</span>
            <span className="control-value tabular-nums">{effectiveDays}</span>
          </div>
          <input
            type="range"
            min={Math.max(nAssets + 10, 60)}
            max={500}
            step={10}
            value={effectiveDays}
            onChange={(e) => setNDays(Math.max(parseInt(e.target.value, 10), nAssets + 10))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Latent Factors (K)</span>
            <span className="control-value tabular-nums">{nFactors}</span>
          </div>
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={nFactors}
            onChange={(e) => setNFactors(parseInt(e.target.value, 10))}
          />
        </div>

        <div className="control-group">
          <div className="control-label-row">
            <span>Factor Loading Strength</span>
            <span className="control-value tabular-nums">{factorStrength.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.25}
            max={1.6}
            step={0.05}
            value={factorStrength}
            onChange={(e) => setFactorStrength(parseFloat(e.target.value))}
          />
        </div>

        <div className="control-group" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-sm" onClick={() => setSeed((s) => s + 23)}>
            <RefreshCw size={14} /> Resample Matrix (Seed {seed})
          </button>
        </div>
      </div>

      {/* Telemetry */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Aspect Ratio q = N/T</div>
          <div className={`metric-value tabular-nums ${sim.q > 0.4 ? 'text-rose' : 'text-cyan'}`}>
            {sim.q.toFixed(3)}
          </div>
          <div className="metric-sub">
            MP Edge λ₊ = {sim.lambdaPlus.toFixed(2)} ({sim.nSignalModes} signal modes)
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">Raw Condition Number κ</div>
          <div className="metric-value tabular-nums text-rose">
            {sim.condRaw > 999 ? `${(sim.condRaw / 1000).toFixed(1)}k` : sim.condRaw.toFixed(1)}
          </div>
          <div className="metric-sub">λ_max / λ_min before clipping</div>
        </div>

        <div className="metric-card">
          <div className="metric-label">RMT-Clipped κ</div>
          <div className="metric-value tabular-nums text-emerald">{sim.condRmt.toFixed(1)}</div>
          <div className="metric-sub">
            {(sim.condRaw / Math.max(sim.condRmt, 1)).toFixed(1)}× better conditioned
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-label">OOS Min-Var Ann. Vol</div>
          <div className="metric-value tabular-nums text-emerald">
            {(sim.oosVolRmt * 100).toFixed(2)}%
          </div>
          <div className="metric-sub">
            vs Raw Sample: {(sim.oosVolRaw * 100).toFixed(2)}% (
            {(((sim.oosVolRaw - sim.oosVolRmt) / Math.max(sim.oosVolRaw, 1e-6)) * 100).toFixed(1)}% vol saved)
          </div>
        </div>
      </div>

      <div className="charts-grid-2">
        {/* MP Density Overlay */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Empirical Eigenvalue Bulk vs. Marchenko-Pastur ρ_MP(λ)</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--chart-1)' }} /> Empirical
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-4)' }} /> MP Law
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${mpPlot.W} ${mpPlot.H}`} className="chart-svg">
            {[0, 0.5, 1].map((f) => {
              const v = f * mpPlot.yMax;
              const y = mpPlot.yScale(v);
              return (
                <g key={f}>
                  <line x1={mpPlot.pad.l} x2={mpPlot.W - mpPlot.pad.r} y1={y} y2={y} className="chart-grid-line" />
                  <text x={mpPlot.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {v.toFixed(1)}
                  </text>
                </g>
              );
            })}
            {mpPlot.densities.map((d, i) => {
              const lamStart = i * mpPlot.binW;
              const x = mpPlot.xScale(lamStart);
              const w = Math.max(2, (mpPlot.binW / mpPlot.xMax) * mpPlot.pw - 1);
              const y = mpPlot.yScale(d);
              const h = mpPlot.pad.t + mpPlot.ph - y;
              const isSignal = lamStart + mpPlot.binW * 0.5 > sim.lambdaPlus;
              return (
                <rect
                  key={i}
                  x={x}
                  y={y}
                  width={w}
                  height={Math.max(0, h)}
                  fill={isSignal ? 'var(--chart-3)' : 'var(--chart-1)'}
                  fillOpacity={isSignal ? 0.85 : 0.6}
                  rx={1}
                >
                  <title>{`λ ∈ [${lamStart.toFixed(2)}, ${(lamStart + mpPlot.binW).toFixed(2)}], density = ${d.toFixed(2)}`}</title>
                </rect>
              );
            })}
            {/* MP curve */}
            <polyline fill="none" stroke="var(--chart-4)" strokeWidth={2.3} points={mpPlot.mpPoly} />
            {/* lambda_+ line */}
            <line
              x1={mpPlot.xScale(sim.lambdaPlus)}
              x2={mpPlot.xScale(sim.lambdaPlus)}
              y1={mpPlot.pad.t}
              y2={mpPlot.pad.t + mpPlot.ph}
              stroke="var(--chart-5)"
              strokeDasharray="4 3"
              strokeWidth={1.6}
            />
            <text
              x={mpPlot.xScale(sim.lambdaPlus) + 4}
              y={mpPlot.pad.t + 12}
              fill="var(--chart-5)"
              className="chart-axis-text"
            >
              λ₊={sim.lambdaPlus.toFixed(2)}
            </text>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const lam = f * mpPlot.xMax;
              return (
                <text key={f} x={mpPlot.xScale(lam)} y={mpPlot.H - 10} textAnchor="middle" className="chart-axis-text">
                  {lam.toFixed(1)}
                </text>
              );
            })}
          </svg>
        </div>

        {/* Scree Plot: Raw vs RMT Clipped */}
        <div className="chart-panel">
          <div className="chart-panel-header">
            <span className="chart-panel-title">Ordered Eigenvalue Spectrum: Raw vs. RMT-Clipped</span>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-5)' }} /> Raw λₖ
              </span>
              <span className="legend-item">
                <span className="legend-line" style={{ background: 'var(--chart-3)' }} /> RMT-Clipped
              </span>
            </div>
          </div>
          <svg viewBox={`0 0 ${screePlot.W} ${screePlot.H}`} className="chart-svg">
            {[0, 0.33, 0.66, 1].map((f) => {
              const v = f * screePlot.maxLam;
              const y = screePlot.yScale(v);
              return (
                <g key={f}>
                  <line x1={screePlot.pad.l} x2={screePlot.W - screePlot.pad.r} y1={y} y2={y} className="chart-grid-line" />
                  <text x={screePlot.pad.l - 6} y={y + 3} textAnchor="end" className="chart-axis-text">
                    {v.toFixed(1)}
                  </text>
                </g>
              );
            })}
            <line
              x1={screePlot.pad.l}
              x2={screePlot.W - screePlot.pad.r}
              y1={screePlot.yScale(sim.lambdaPlus)}
              y2={screePlot.yScale(sim.lambdaPlus)}
              stroke="var(--chart-4)"
              strokeDasharray="4 3"
              strokeWidth={1.3}
            />
            <polyline fill="none" stroke="var(--chart-5)" strokeWidth={1.8} points={screePlot.rawPoly} />
            <polyline fill="none" stroke="var(--chart-3)" strokeWidth={2.2} points={screePlot.clipPoly} />
            {sim.eigenvalues.slice(0, Math.min(8, sim.eigenvalues.length)).map((l, i) => (
              <circle
                key={i}
                cx={screePlot.xScale(i)}
                cy={screePlot.yScale(l)}
                r={3.2}
                fill={l > sim.lambdaPlus ? 'var(--chart-3)' : 'var(--chart-5)'}
              >
                <title>{`Mode #${i + 1}: raw λ = ${l.toFixed(3)}, clipped = ${sim.clippedEigenvalues[i].toFixed(3)}`}</title>
              </circle>
            ))}
            <text x={screePlot.pad.l} y={screePlot.H - 10} className="chart-axis-text">
              k = 1
            </text>
            <text
              x={screePlot.W - screePlot.pad.r}
              y={screePlot.H - 10}
              textAnchor="end"
              className="chart-axis-text"
            >
              k = {nAssets}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
