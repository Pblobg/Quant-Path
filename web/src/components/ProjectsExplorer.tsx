import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FolderGit2,
  ListChecks,
  ShieldQuestion,
  Sparkles,
  Terminal,
} from 'lucide-react';
import type { ProjectSpec } from '../types/course';
import { MathBlock } from '../utils/katexRender';
import { MathMarkdown } from './MathMarkdown';

interface ProjectsExplorerProps {
  projects: ProjectSpec[];
}

export function ProjectsExplorer({ projects }: ProjectsExplorerProps) {
  const [selectedId, setSelectedId] = useState<string>(projects[0]?.id ?? '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openQaIdx, setOpenQaIdx] = useState<number | null>(0);

  const active = projects.find((p) => p.id === selectedId) ?? projects[0];

  const copyText = (text: string, key: string) => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
      })
      .catch(() => {
        // Clipboard unavailable or denied — do not show false confirmation
      });
  };

  if (!active) {
    return (
      <div className="card">
        <p>No projects loaded.</p>
      </div>
    );
  }

  return (
    <div>
      <header className="page-header">
        <div className="eyebrow-row">
          <span className="badge badge-primary">
            <FolderGit2 size={12} /> PYTHON RESEARCH LAB
          </span>
          <span className="badge badge-emerald">
            {projects.length} Hands-On Quantitative Implementations
          </span>
        </div>
        <h1 className="page-title">Projects &amp; Python Lab Explorer</h1>
        <p className="page-subtitle">
          Three focused mini-projects plus the institutional CV Capstone in <code>quantlab/</code>.
          Each spec includes exact mathematical formulations, CLI test runners, and defense questions.
        </p>
      </header>

      {/* Project Selector Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
          gap: 12,
          marginBottom: 24,
        }}
      >
        {projects.map((p) => {
          const isSelected = p.id === active.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedId(p.id);
                setOpenQaIdx(0);
              }}
              style={{
                minWidth: 0,
                width: '100%',
                overflow: 'hidden',
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                border: `1px solid ${
                  isSelected ? 'var(--accent-primary)' : 'var(--border-default)'
                }`,
                background: isSelected ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
                cursor: 'pointer',
                transition: 'all 0.14s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                <span className={`badge ${p.badge === 'CV Capstone' ? 'badge-emerald' : 'badge-cyan'}`}>
                  {p.badge}
                </span>
                {p.cvReady && (
                  <span className="badge badge-amber" style={{ fontSize: 10 }}>
                    CV-Ready
                  </span>
                )}
              </div>
              <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                {p.title}
              </div>
              <div
                className="mono"
                style={{
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  marginTop: 5,
                  overflowWrap: 'anywhere',
                }}
              >
                {p.repoDir}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Project Detail */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <section className="card">
          <div className="eyebrow-row">
            <span className={`badge ${active.badge === 'CV Capstone' ? 'badge-emerald' : 'badge-cyan'}`}>
              {active.badge}
            </span>
            <span className="badge mono">{active.repoDir}</span>
            {active.cvReady && (
              <span className="badge badge-amber">
                <Sparkles size={11} /> Portfolio / CV Highlight
              </span>
            )}
          </div>
          <h2 style={{ margin: '6px 0 8px', fontSize: 23, fontWeight: 700, color: 'var(--text-primary)' }}>
            {active.title}
          </h2>
          <p style={{ margin: '0 0 16px', color: 'var(--text-muted)', fontSize: 15 }}>
            {active.subtitle}
          </p>

          {/* Skills & Prerequisites */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 14, marginBottom: 18 }}>
            <div style={{ minWidth: 0, padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' }}>
              <div className="metric-label">Physics Prerequisites</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {active.physicsPrerequisites.map((req, i) => (
                  <span key={i} className="badge">{req}</span>
                ))}
              </div>
            </div>
            <div style={{ minWidth: 0, padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)' }}>
              <div className="metric-label">Quant Research Skills</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {active.quantSkills.map((sk, i) => (
                  <span key={i} className="badge badge-primary">{sk}</span>
                ))}
              </div>
            </div>
          </div>

          <h3 style={{ margin: '0 0 8px', fontSize: 15.5, color: 'var(--text-primary)' }}>
            Problem Statement
          </h3>
          <MathMarkdown content={active.problemStatement} />

          <div className="formula-card" style={{ marginTop: 18 }}>
            <div className="formula-label">Core Mathematical Formulation</div>
            <MathBlock latex={active.mathematicalFormulationLatex} />
          </div>

          {/* CLI Runner Commands */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
              gap: 12,
              marginTop: 18,
            }}
          >
            {[
              { label: 'Run Research Pipeline', cmd: active.runCommand, key: 'run' },
              { label: 'Run Pytest Verification Suite', cmd: active.testCommand, key: 'test' },
            ].map((item) => (
              <div
                key={item.key}
                style={{
                  minWidth: 0,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-code)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="mono" style={{ fontSize: 10.5, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 }}>
                    <Terminal size={11} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {item.label}
                  </div>
                  <code className="mono" style={{ fontSize: 12.5, color: '#22d3ee', wordBreak: 'break-all' }}>
                    {item.cmd}
                  </code>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-label={`Copy ${item.label.toLowerCase()} command`}
                  title={copiedKey === `${active.id}-${item.key}` ? 'Copied' : `Copy ${item.label}`}
                  onClick={() => copyText(item.cmd, `${active.id}-${item.key}`)}
                >
                  {copiedKey === `${active.id}-${item.key}` ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Implementation Steps + CV Bullets */}
        <div className="charts-grid-2">
          <section className="card">
            <div className="card-header">
              <h3 className="card-title">
                <ListChecks size={16} color="var(--accent-cyan)" /> Implementation Architecture
              </h3>
            </div>
            <ol style={{ margin: 0, paddingLeft: 20, color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.65 }}>
              {active.implementationSteps.map((step, idx) => (
                <li key={idx} style={{ marginBottom: 8 }}>
                  <MathMarkdown content={step} />
                </li>
              ))}
            </ol>
          </section>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Sparkles size={16} color="var(--accent-amber)" /> Resume / CV Bullets
              </h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  copyText(
                    active.cvBullets.map((b) => `- ${b}`).join('\n'),
                    `${active.id}-bullets`
                  )
                }
              >
                {copiedKey === `${active.id}-bullets` ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === `${active.id}-bullets` ? 'Copied' : 'Copy All'}
              </button>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.65 }}>
              {active.cvBullets.map((b, idx) => (
                <li key={idx} style={{ marginBottom: 10 }}>
                  <MathMarkdown content={b} />
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Interview Defense Questions */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">
              <ShieldQuestion size={17} color="var(--accent-emerald)" /> Interview Defense Questions for This Project
            </h3>
            <span className="badge">{active.interviewDefenseQuestions.length} Q&amp;A</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {active.interviewDefenseQuestions.map((qa, idx) => {
              const isOpen = openQaIdx === idx;
              return (
                <div
                  key={idx}
                  style={{
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-default)',
                    background: 'var(--bg-surface-subtle)',
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenQaIdx(isOpen ? null : idx)}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: 14,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <MathMarkdown content={qa.question} inline />
                    {isOpen ? <ChevronUp size={16} style={{ flexShrink: 0 }} /> : <ChevronDown size={16} style={{ flexShrink: 0 }} />}
                  </button>
                  {isOpen && (
                    <div
                      style={{
                        padding: '0 16px 14px',
                        borderTop: '1px solid var(--border-subtle)',
                        paddingTop: 12,
                      }}
                    >
                      <MathMarkdown content={qa.answer} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
