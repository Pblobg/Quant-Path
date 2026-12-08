import { Activity } from 'lucide-react';
import type { SimulatorId } from '../types/course';
import { MathMarkdown } from '../components/MathMarkdown';
import { StylizedFactsSim } from './StylizedFactsSim';
import { DeltaHedgingSim } from './DeltaHedgingSim';
import { OuKalmanSim } from './OuKalmanSim';
import { RmtSpectrumSim } from './RmtSpectrumSim';
import { MlPurgedCvSim } from './MlPurgedCvSim';
import { AlmgrenChrissSim } from './AlmgrenChrissSim';

interface SimulatorHostProps {
  simulatorId: SimulatorId;
  brief: string;
}

const SIMULATOR_LABELS: Record<SimulatorId, { name: string; tag: string }> = {
  'stylized-facts': {
    name: 'Stylized Facts, Fat Tails & GARCH-Jump Lab',
    tag: 'MODULE 1 · EMPIRICAL DYNAMICS',
  },
  'delta-hedging': {
    name: 'Discrete Black-Scholes Delta Hedging & Leland Lab',
    tag: 'MODULE 2 · STOCHASTIC CALCULUS',
  },
  'ou-kalman': {
    name: 'Ornstein-Uhlenbeck Spread & 2D Kalman Filter Lab',
    tag: 'MODULE 3 · STAT ARB & FILTERING',
  },
  'rmt-spectrum': {
    name: 'Random Matrix Theory & Marchenko-Pastur Eigenvalue Lab',
    tag: 'MODULE 4 · PORTFOLIO SPECTRAL CLEANING',
  },
  'ml-purged-cv': {
    name: 'Purged & Embargoed K-Fold CV vs. Leaky K-Fold Leakage Lab',
    tag: 'MODULE 5 · FINANCIAL ML VALIDATION',
  },
  'almgren-chriss': {
    name: 'Almgren-Chriss Optimal Execution & Efficient Frontier Lab',
    tag: 'MODULE 6 · MARKET MICROSTRUCTURE',
  },
};

export function SimulatorHost({ simulatorId, brief }: SimulatorHostProps) {
  const meta = SIMULATOR_LABELS[simulatorId];

  return (
    <section className="sim-shell">
      <div className="sim-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="badge badge-cyan">
              <Activity size={12} /> LIVE INTERACTIVE LAB
            </span>
            <span className="badge">{meta.tag}</span>
          </div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: 'var(--text-primary)' }}>
            {meta.name}
          </h3>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', maxWidth: 460 }}>
          <MathMarkdown content={brief} inline />
        </p>
      </div>

      <div className="sim-body">
        {simulatorId === 'stylized-facts' && <StylizedFactsSim />}
        {simulatorId === 'delta-hedging' && <DeltaHedgingSim />}
        {simulatorId === 'ou-kalman' && <OuKalmanSim />}
        {simulatorId === 'rmt-spectrum' && <RmtSpectrumSim />}
        {simulatorId === 'ml-purged-cv' && <MlPurgedCvSim />}
        {simulatorId === 'almgren-chriss' && <AlmgrenChrissSim />}
      </div>
    </section>
  );
}
