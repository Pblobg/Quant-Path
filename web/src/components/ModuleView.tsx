import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  HelpCircle,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import type { CourseModule } from '../types/course';
import { MathBlock } from '../utils/katexRender';
import { MathMarkdown } from './MathMarkdown';
import { SimulatorHost } from '../simulators/SimulatorHost';

type ModuleTab = 'theory' | 'simulator' | 'codelab' | 'quiz';

interface ModuleViewProps {
  module: CourseModule;
  isCompleted: boolean;
  onToggleComplete: (moduleId: string) => void;
  quizAnswers: Record<string, number>;
  onAnswerQuiz: (quizId: string, optionIndex: number) => void;
  onResetModuleQuizzes: (quizIds: string[]) => void;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function ModuleView({
  module,
  isCompleted,
  onToggleComplete,
  quizAnswers,
  onAnswerQuiz,
  onResetModuleQuizzes,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}: ModuleViewProps) {
  const [activeTab, setActiveTab] = useState<ModuleTab>('theory');
  const [codeMode, setCodeMode] = useState<'starter' | 'solution'>('starter');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('theory');
    setCodeMode('starter');
  }, [module.id]);

  const selectTab = (tab: ModuleTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const copyText = (text: string, id: string) => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id);
        window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
      })
      .catch(() => {
        // Clipboard unavailable or denied — do not show false confirmation
      });
  };

  const answeredCount = module.quizzes.filter((q) => quizAnswers[q.id] !== undefined).length;
  const correctCount = module.quizzes.filter((q) => quizAnswers[q.id] === q.correctIndex).length;

  const measureBadgeClass =
    module.measureTag === 'P-Measure (Alpha)'
      ? 'badge-emerald'
      : module.measureTag === 'Q-Measure (Pricing)'
        ? 'badge-cyan'
        : module.measureTag === 'Both P & Q'
          ? 'badge-primary'
          : 'badge-amber';

  return (
    <div>
      {/* Header */}
      <header className="page-header">
        <div className="eyebrow-row">
          <span className="badge badge-primary">MODULE 0{module.number}</span>
          <span className={`badge ${measureBadgeClass}`}>{module.measureTag}</span>
          <span className="badge">
            <Clock size={12} /> {module.estimatedHours} hrs
          </span>
          <button
            type="button"
            className={`btn btn-sm ${isCompleted ? 'btn-emerald' : ''}`}
            style={{ marginLeft: 'auto' }}
            onClick={() => onToggleComplete(module.id)}
          >
            <CheckCircle2 size={14} />
            {isCompleted ? 'Completed' : 'Mark Module Complete'}
          </button>
        </div>

        <h1 className="page-title">{module.title}</h1>
        <p className="page-subtitle">{module.subtitle}</p>
      </header>

      {/* Physics Bridge Card */}
      <section className="physics-bridge" aria-label="Physics to Quantitative Finance Bridge">
        <div className="physics-bridge-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13.5 }}>
            <Atom size={16} color="var(--accent-primary-hover)" />
            <span>Physics → Quant Research Mathematical Bridge</span>
          </div>
          <span className="badge badge-primary">Isomorphism &amp; Limits</span>
        </div>

        <div className="physics-bridge-grid">
          <div className="bridge-col">
            <div className="bridge-col-tag">Theoretical / Statistical Physics</div>
            <h3 className="bridge-col-title">{module.physicsBridge.physicsConcept}</h3>
            <div className="bridge-eq">
              <MathBlock latex={module.physicsBridge.physicsEquationLatex} />
            </div>
          </div>
          <div className="bridge-col">
            <div className="bridge-col-tag">Quantitative Finance Analog</div>
            <h3 className="bridge-col-title">{module.physicsBridge.quantConcept}</h3>
            <div className="bridge-eq">
              <MathBlock latex={module.physicsBridge.quantEquationLatex} />
            </div>
          </div>
        </div>

        <div className="bridge-break">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
            <AlertTriangle size={16} color="var(--accent-amber)" style={{ flexShrink: 0, marginTop: 3 }} />
            <div>
              <strong>Where the Physics Analogy Breaks: </strong>
              <MathMarkdown content={module.physicsBridge.whereAnalogyBreaks} />
            </div>
          </div>
        </div>
      </section>

      {/* Module Tabs */}
      <div className="tabs-bar" role="tablist" aria-label="Module sections">
        <button
          id={`tab-${module.id}-theory`}
          type="button"
          role="tab"
          aria-selected={activeTab === 'theory'}
          aria-controls={`panel-${module.id}-theory`}
          className={`tab-btn ${activeTab === 'theory' ? 'active' : ''}`}
          onClick={() => selectTab('theory')}
        >
          <BookOpen size={15} /> Monograph ({module.sections.length})
        </button>
        <button
          id={`tab-${module.id}-simulator`}
          type="button"
          role="tab"
          aria-selected={activeTab === 'simulator'}
          aria-controls={`panel-${module.id}-simulator`}
          className={`tab-btn ${activeTab === 'simulator' ? 'active' : ''}`}
          onClick={() => selectTab('simulator')}
        >
          <Activity size={15} /> Live Simulator
        </button>
        <button
          id={`tab-${module.id}-codelab`}
          type="button"
          role="tab"
          aria-selected={activeTab === 'codelab'}
          aria-controls={`panel-${module.id}-codelab`}
          className={`tab-btn ${activeTab === 'codelab' ? 'active' : ''}`}
          onClick={() => selectTab('codelab')}
        >
          <Code2 size={15} /> Code Lab Workbench
        </button>
        <button
          id={`tab-${module.id}-quiz`}
          type="button"
          role="tab"
          aria-selected={activeTab === 'quiz'}
          aria-controls={`panel-${module.id}-quiz`}
          className={`tab-btn ${activeTab === 'quiz' ? 'active' : ''}`}
          onClick={() => selectTab('quiz')}
        >
          <HelpCircle size={15} /> Mastery Quiz ({correctCount}/{module.quizzes.length})
        </button>
      </div>

      {/* TAB 1: THEORY */}
      {activeTab === 'theory' && (
        <div
          id={`panel-${module.id}-theory`}
          role="tabpanel"
          aria-labelledby={`tab-${module.id}-theory`}
          style={{ display: 'flex', flexDirection: 'column', gap: 22 }}
        >
          {module.sections.map((sec, idx) => (
            <article key={sec.id} className="card">
              <div className="card-header">
                <h2 className="card-title" style={{ fontSize: 19 }}>
                  <span className="badge badge-primary" style={{ marginRight: 4 }}>
                    {module.number}.{idx + 1}
                  </span>
                  {sec.title.replace(/^\d+\.\d+\s+/, '')}
                </h2>
              </div>

              <MathMarkdown content={sec.markdownAndMath} />

              {sec.keyFormulas && sec.keyFormulas.length > 0 && (
                <div className="formula-grid">
                  {sec.keyFormulas.map((f, fIdx) => (
                    <div key={fIdx} className="formula-card">
                      <div className="formula-label">{f.label}</div>
                      <MathBlock latex={f.latex} />
                      <div className="formula-intuition">
                        <MathMarkdown content={f.intuition} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sec.pitfallCallout && (
                <div className="pitfall-callout">
                  <div className="pitfall-title">
                    <AlertTriangle size={15} /> {sec.pitfallCallout.title}
                  </div>
                  <MathMarkdown content={sec.pitfallCallout.body} />
                </div>
              )}

              {sec.pythonSnippet && (
                <div className="code-block-card">
                  <div className="code-block-header">
                    <span>{sec.pythonSnippet.title}</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '3px 9px', fontSize: 11 }}
                      onClick={() => copyText(sec.pythonSnippet!.code, `snip-${sec.id}`)}
                    >
                      {copiedId === `snip-${sec.id}` ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === `snip-${sec.id}` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="code-block-pre">
                    <code>{sec.pythonSnippet.code}</code>
                  </pre>
                  <div className="code-block-footer">
                    <MathMarkdown content={sec.pythonSnippet.explanation} />
                  </div>
                </div>
              )}
            </article>
          ))}

          {/* Quick callout to jump to Simulator */}
          <div
            className="card"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 14,
              borderColor: 'var(--accent-primary-border)',
              background: 'var(--accent-primary-soft)',
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-primary)' }}>
                Ready to test the theory interactively?
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                <MathMarkdown content={module.simulatorBrief} inline />
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => selectTab('simulator')}>
              <Activity size={15} /> Open Live Simulator
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: LIVE SIMULATOR */}
      {activeTab === 'simulator' && (
        <div
          id={`panel-${module.id}-simulator`}
          role="tabpanel"
          aria-labelledby={`tab-${module.id}-simulator`}
        >
          <SimulatorHost simulatorId={module.simulatorId} brief={module.simulatorBrief} />
        </div>
      )}

      {/* TAB 3: CODE LAB WORKBENCH */}
      {activeTab === 'codelab' && (
        <section
          id={`panel-${module.id}-codelab`}
          role="tabpanel"
          aria-labelledby={`tab-${module.id}-codelab`}
          className="card"
        >
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span className="badge badge-cyan">PYTHON RESEARCH LAB</span>
                <span className="badge mono">{module.codeLab.repoPath}</span>
              </div>
              <h2 className="card-title" style={{ fontSize: 19 }}>
                {module.codeLab.title}
              </h2>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`pill-btn ${codeMode === 'starter' ? 'active' : ''}`}
                onClick={() => setCodeMode('starter')}
              >
                Starter Skeleton
              </button>
              <button
                type="button"
                className={`pill-btn ${codeMode === 'solution' ? 'active' : ''}`}
                onClick={() => setCodeMode('solution')}
              >
                Reference Solution
              </button>
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <MathMarkdown content={module.codeLab.objective} />
          </div>

          <div className="formula-card" style={{ marginBottom: 18 }}>
            <div className="formula-label">Mathematical Specification Hint</div>
            <MathBlock latex={module.codeLab.mathHintLatex} />
          </div>

          <div className="code-block-card" style={{ marginTop: 0 }}>
            <div className="code-block-header">
              <span>
                {module.codeLab.repoPath} —{' '}
                {codeMode === 'starter' ? 'Starter Skeleton' : 'Reference Implementation'}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '3px 9px', fontSize: 11 }}
                onClick={() =>
                  copyText(
                    codeMode === 'starter'
                      ? module.codeLab.starterCode
                      : module.codeLab.solutionCode,
                    `lab-${module.codeLab.id}-${codeMode}`
                  )
                }
              >
                {copiedId === `lab-${module.codeLab.id}-${codeMode}` ? (
                  <Check size={12} />
                ) : (
                  <Copy size={12} />
                )}
                {copiedId === `lab-${module.codeLab.id}-${codeMode}` ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <pre className="code-block-pre">
              <code>
                {codeMode === 'starter' ? module.codeLab.starterCode : module.codeLab.solutionCode}
              </code>
            </pre>
          </div>

          {/* Verification Command */}
          <div
            style={{
              marginTop: 18,
              padding: '12px 15px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-surface-subtle)',
              border: '1px solid var(--border-default)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 240px' }}>
              <Terminal size={16} color="var(--accent-emerald)" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase' }} className="mono">
                  Verification Command (Run in Repo Root)
                </div>
                <code className="mono" style={{ fontSize: 13, color: 'var(--accent-cyan)', overflowWrap: 'anywhere' }}>
                  {module.codeLab.verificationCommand}
                </code>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => copyText(module.codeLab.verificationCommand, `cmd-${module.codeLab.id}`)}
            >
              {copiedId === `cmd-${module.codeLab.id}` ? <Check size={13} /> : <Copy size={13} />}
              {copiedId === `cmd-${module.codeLab.id}` ? 'Copied CLI' : 'Copy Command'}
            </button>
          </div>
        </section>
      )}

      {/* TAB 4: MASTERY QUIZ */}
      {activeTab === 'quiz' && (
        <div
          id={`panel-${module.id}-quiz`}
          role="tabpanel"
          aria-labelledby={`tab-${module.id}-quiz`}
        >
          <div
            className="card"
            style={{
              marginBottom: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              padding: '14px 20px',
            }}
          >
            <div className="mono tabular-nums" style={{ fontSize: 13.5 }}>
              Score:{' '}
              <strong className="text-emerald">
                {correctCount} / {module.quizzes.length}
              </strong>{' '}
              correct ({answeredCount} answered)
            </div>
            {answeredCount > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onResetModuleQuizzes(module.quizzes.map((q) => q.id))}
              >
                <RotateCcw size={13} /> Reset Module Quiz
              </button>
            )}
          </div>

          {module.quizzes.map((q, qIdx) => {
            const selected = quizAnswers[q.id];
            const isAnswered = selected !== undefined;
            const diffBadge =
              q.difficulty === 'QR Interview'
                ? 'badge-rose'
                : q.difficulty === 'Derivation'
                  ? 'badge-amber'
                  : 'badge-cyan';

            return (
              <div key={q.id} className="quiz-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <span className="badge">Q{qIdx + 1}</span>
                  <span className={`badge ${diffBadge}`}>{q.difficulty}</span>
                  {isAnswered && (
                    <span
                      className={`badge ${
                        selected === q.correctIndex ? 'badge-emerald' : 'badge-rose'
                      }`}
                    >
                      {selected === q.correctIndex ? 'Correct' : 'Incorrect'}
                    </span>
                  )}
                </div>

                <div style={{ marginBottom: 12 }}>
                  <MathMarkdown content={q.prompt} />
                </div>

                <div>
                  {q.options.map((opt, optIdx) => {
                    let cls = 'quiz-option';
                    if (isAnswered) {
                      if (optIdx === q.correctIndex) cls += ' correct';
                      else if (optIdx === selected) cls += ' incorrect';
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        className={cls}
                        disabled={isAnswered}
                        aria-pressed={selected === optIdx}
                        onClick={() => onAnswerQuiz(q.id, optIdx)}
                      >
                        <span className="quiz-letter">{String.fromCharCode(65 + optIdx)}</span>
                        <div style={{ flex: 1 }}>
                          <MathMarkdown content={opt} />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {isAnswered && (
                  <div className="quiz-explanation">
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--accent-primary-hover)',
                        marginBottom: 6,
                      }}
                      className="mono"
                    >
                      Mathematical Derivation &amp; Explanation
                    </div>
                    <MathMarkdown content={q.explanation} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Module Footer Pagination */}
      <div
        style={{
          marginTop: 32,
          paddingTop: 20,
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <button type="button" className="btn" disabled={!hasPrev} onClick={onPrev} style={{ opacity: hasPrev ? 1 : 0.45 }}>
          <ArrowLeft size={15} /> Previous Module
        </button>

        <button
          type="button"
          className={`btn ${isCompleted ? 'btn-emerald' : 'btn-primary'}`}
          onClick={() => onToggleComplete(module.id)}
        >
          <CheckCircle2 size={15} />
          {isCompleted ? 'Module Completed' : 'Complete Module & Save Progress'}
        </button>

        <button type="button" className="btn" disabled={!hasNext} onClick={onNext} style={{ opacity: hasNext ? 1 : 0.45 }}>
          Next Module <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
