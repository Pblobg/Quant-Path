import { useState } from 'react';
import { Briefcase, Check, Copy, FileText, ShieldCheck, Sparkles } from 'lucide-react';
import type { ProjectSpec } from '../types/course';
import { MathMarkdown } from './MathMarkdown';

interface CvPlaybookProps {
  projects: ProjectSpec[];
}

const PHYSICS_TO_QUANT_TRANSLATIONS = [
  {
    physics: 'Monte Carlo simulations in statistical mechanics / lattice QCD',
    quant: 'Variance-reduced stochastic simulation for derivatives pricing, tail risk, and path-dependent P&L attribution',
  },
  {
    physics: 'Kalman filtering / Bayesian state estimation in noisy detector telemetry',
    quant: 'Online adaptive state-space filtering for time-varying hedge ratios and microstructure regime tracking',
  },
  {
    physics: 'Random Matrix Theory (Wigner / Marchenko-Pastur) in nuclear & condensed matter spectra',
    quant: 'Spectral denoising of high-dimensional asset correlation matrices to eliminate Markowitz estimation error',
  },
  {
    physics: 'Lagrangian variational optimization & control theory',
    quant: 'Almgren-Chriss optimal execution trajectories balancing temporary market impact against inventory variance',
  },
  {
    physics: 'Blind analysis & strict holdout hygiene in experimental physics collaborations',
    quant: 'Purged & embargoed walk-forward cross-validation and Deflated Sharpe Ratio multiple-testing control',
  },
];

const LATEX_ESCAPE_MAP: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\{',
  '}': '\\}',
  '%': '\\%',
  '&': '\\&',
  _: '\\_',
  '#': '\\#',
  $: '\\$',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
};

/** Single-pass LaTeX text-mode escaper (avoids double-escaping braces inside replacement commands). */
export function escapeLatex(s: string): string {
  return s.replace(/[\\{}%&_#$^~]/g, (ch) => LATEX_ESCAPE_MAP[ch] ?? ch);
}

export function CvPlaybook({ projects }: CvPlaybookProps) {
  const [format, setFormat] = useState<'latex' | 'markdown'>('latex');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const cvProjects = projects.filter((p) => p.cvReady);
  const featured = cvProjects.length > 0 ? cvProjects : projects;

  const copyText = (text: string, id: string) => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id);
        window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
      })
      .catch(() => {
        // Clipboard unavailable or denied — do not show false confirmation
      });
  };

  const formatBlock = (p: ProjectSpec) => {
    if (format === 'latex') {
      const items = p.cvBullets.map((b) => `  \\item ${escapeLatex(b)}`).join('\n');
      return `\\textbf{${escapeLatex(p.title)}} \\hfill \\textit{Python, NumPy, SciPy}\n\\begin{itemize}[leftmargin=*,nosep]\n${items}\n\\end{itemize}`;
    }
    const items = p.cvBullets.map((b) => `- ${b}`).join('\n');
    return `### ${p.title} (\`${p.repoDir}\`)\n${items}`;
  };

  return (
    <div>
      <header className="page-header">
        <div className="eyebrow-row">
          <span className="badge badge-primary">
            <Briefcase size={12} /> CV &amp; CAREER PLAYBOOK
          </span>
          <span className="badge badge-emerald">Physics-to-Quant Positioning</span>
        </div>
        <h1 className="page-title">CV Bullets &amp; Interview Defense Playbook</h1>
        <p className="page-subtitle">
          How to translate a theoretical or experimental physics background into high-signal Quantitative Researcher
          resume entries—without buzzword inflation or unverified backtest claims.
        </p>
      </header>

      {/* Physics-to-Quant Framing Matrix */}
      <section className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <h2 className="card-title">
            <Sparkles size={17} color="var(--accent-cyan)" /> Physics-to-Quant Translation Matrix
          </h2>
          <span className="badge">Resume Framing</span>
        </div>
        <div className="prose-table-wrap" style={{ margin: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '44%' }}>Your Physics Background</th>
                <th>How Quant Research Hiring Committees Read It</th>
              </tr>
            </thead>
            <tbody>
              {PHYSICS_TO_QUANT_TRANSLATIONS.map((row, idx) => (
                <tr key={idx}>
                  <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{row.physics}</td>
                  <td>{row.quant}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Copyable CV Snippets (LaTeX / Markdown) */}
      <section className="card" style={{ marginBottom: 22 }}>
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="card-title">
            <FileText size={17} color="var(--accent-primary-hover)" /> Ready-to-Paste Project CV Entries
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`pill-btn ${format === 'latex' ? 'active' : ''}`}
              onClick={() => setFormat('latex')}
            >
              LaTeX Format
            </button>
            <button
              type="button"
              className={`pill-btn ${format === 'markdown' ? 'active' : ''}`}
              onClick={() => setFormat('markdown')}
            >
              Markdown Format
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {featured.map((p) => {
            const snippet = formatBlock(p);
            const cid = `cv-${p.id}-${format}`;
            return (
              <div key={p.id} className="code-block-card" style={{ marginTop: 0 }}>
                <div className="code-block-header">
                  <span>
                    {p.badge}: {p.title}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '3px 10px', fontSize: 11.5 }}
                    onClick={() => copyText(snippet, cid)}
                  >
                    {copiedId === cid ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId === cid ? 'Copied' : `Copy ${format === 'latex' ? 'LaTeX' : 'Markdown'}`}
                  </button>
                </div>
                <pre className="code-block-pre" style={{ whiteSpace: 'pre-wrap' }}>
                  <code>{snippet}</code>
                </pre>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interview Defense Cards across All Projects */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldCheck size={17} color="var(--accent-emerald)" /> Technical Deep-Dive Defense Cards
          </h2>
          <span className="badge">Expect Follow-Ups on Every Resume Bullet</span>
        </div>
        <p style={{ margin: '0 0 16px', fontSize: 14, color: 'var(--text-muted)' }}>
          Every bullet on a QR resume is an invitation for a 15-minute whiteboard interrogation.
          Practice defending the exact failure modes, transaction-cost sensitivity, and statistical assumptions below.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 14 }}>
          {projects.flatMap((p) =>
            p.interviewDefenseQuestions.map((qa, idx) => (
              <div
                key={`${p.id}-${idx}`}
                style={{
                  minWidth: 0,
                  padding: '15px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-subtle)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <span className={`badge ${p.badge === 'CV Capstone' ? 'badge-emerald' : 'badge-cyan'}`} style={{ alignSelf: 'flex-start' }}>
                  {p.badge}
                </span>
                <div style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--text-primary)' }}>
                  <MathMarkdown content={qa.question} inline />
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  <MathMarkdown content={qa.answer} />
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
