import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Eye, EyeOff, Lightbulb, Search } from 'lucide-react';
import type { InterviewProblem } from '../types/course';
import { MathMarkdown } from './MathMarkdown';

interface InterviewArenaProps {
  problems: InterviewProblem[];
  masteredIds: string[];
  onToggleMastered: (id: string) => void;
}

const CATEGORIES = [
  'All',
  'Stochastic Calculus',
  'Linear Algebra & RMT',
  'Statistics & Alpha',
  'ML in Finance',
  'Market Microstructure',
] as const;

export function InterviewArena({
  problems,
  masteredIds,
  onToggleMastered,
}: InterviewArenaProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'mastered'>('all');
  const [query, setQuery] = useState('');
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [revealedSolutions, setRevealedSolutions] = useState<Record<string, boolean>>({});

  const validMasteredSet = useMemo(() => {
    const activeIds = new Set(problems.map((p) => p.id));
    return new Set(masteredIds.filter((id) => activeIds.has(id)));
  }, [problems, masteredIds]);

  const validMasteredCount = validMasteredSet.size;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return problems.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      const isMastered = validMasteredSet.has(p.id);
      if (statusFilter === 'todo' && isMastered) return false;
      if (statusFilter === 'mastered' && !isMastered) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.question.toLowerCase().includes(q) &&
        !p.firmStyle.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [problems, selectedCategory, statusFilter, query, validMasteredSet]);

  const masteredPct =
    problems.length > 0 ? Math.round((validMasteredCount / problems.length) * 100) : 0;

  return (
    <div>
      <header className="page-header">
        <div className="eyebrow-row">
          <span className="badge badge-primary">
            <Award size={12} /> QR INTERVIEW ARENA
          </span>
          <span className="badge badge-emerald">
            {validMasteredCount} / {problems.length} Mastered ({masteredPct}%)
          </span>
        </div>
        <h1 className="page-title">Quantitative Researcher Interview Bank</h1>
        <p className="page-subtitle">
          High-signal derivation, probability, RMT, and microstructure questions styled after
          Jane Street, Citadel, Two Sigma, HRT, and Renaissance technical rounds. Attempt first, then reveal hints progressively.
        </p>
      </header>

      {/* Progress & Filter Controls */}
      <div className="metrics-grid" style={{ marginBottom: 18 }}>
        <div className="metric-card">
          <div className="metric-label">Total Bank</div>
          <div className="metric-value tabular-nums">{problems.length}</div>
          <div className="metric-sub">Across 5 QR pillars</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Mastered</div>
          <div className="metric-value tabular-nums text-emerald">{validMasteredCount}</div>
          <div className="metric-sub">{masteredPct}% readiness</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Remaining</div>
          <div className="metric-value tabular-nums text-amber">
            {Math.max(0, problems.length - validMasteredCount)}
          </div>
          <div className="metric-sub">Saved in browser storage</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Showing Now</div>
          <div className="metric-value tabular-nums text-cyan">{filtered.length}</div>
          <div className="metric-sub">Matching current filters</div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="filter-bar">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`pill-btn ${selectedCategory === cat ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Search + Status Filter */}
      <div className="filter-bar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {(
            [
              ['all', 'All Problems'],
              ['todo', 'To Review'],
              ['mastered', 'Mastered'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`pill-btn ${statusFilter === val ? 'active' : ''}`}
              onClick={() => setStatusFilter(val)}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', flex: '1 1 220px', maxWidth: '100%' }}>
          <Search
            size={14}
            color="var(--text-faint)"
            style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}
          />
          <input
            type="text"
            className="search-input"
            style={{ paddingLeft: 30 }}
            aria-label="Filter interview problems by topic, firm, or keyword"
            placeholder="Filter by topic, firm, keyword..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Problem Cards */}
      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 36 }}>
          No interview problems match your active filters.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {filtered.map((p, idx) => {
            const isMastered = validMasteredSet.has(p.id);
            const showHint = !!revealedHints[p.id];
            const showSol = !!revealedSolutions[p.id];

            return (
              <article
                key={p.id}
                className="card"
                style={{
                  borderColor: isMastered ? 'var(--accent-emerald-border)' : undefined,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 7 }}>
                    <span className="badge mono">#{idx + 1}</span>
                    <span className="badge badge-cyan">{p.category}</span>
                    <span className="badge badge-amber">{p.firmStyle}</span>
                  </div>

                  <button
                    type="button"
                    className={`btn btn-sm ${isMastered ? 'btn-emerald' : ''}`}
                    onClick={() => onToggleMastered(p.id)}
                  >
                    <CheckCircle2 size={14} />
                    {isMastered ? 'Mastered' : 'Mark Mastered'}
                  </button>
                </div>

                <h2 style={{ margin: '0 0 10px', fontSize: 17.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {p.title}
                </h2>

                <div style={{ marginBottom: 14 }}>
                  <MathMarkdown content={p.question} />
                </div>

                {/* Progressive Reveal Buttons */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setRevealedHints((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                    }
                  >
                    <Lightbulb size={14} color="var(--accent-amber)" />
                    {showHint ? 'Hide Hint' : 'Show Hint'}
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      setRevealedSolutions((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                    }
                  >
                    {showSol ? <EyeOff size={14} /> : <Eye size={14} />}
                    {showSol ? 'Hide Solution' : 'Reveal Full Solution'}
                  </button>
                </div>

                {showHint && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: '12px 15px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--accent-amber-soft)',
                      border: '1px solid var(--accent-amber-border)',
                    }}
                  >
                    <div className="mono" style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent-amber)', textTransform: 'uppercase', marginBottom: 5 }}>
                      Strategic Hint
                    </div>
                    <MathMarkdown content={p.hint} />
                  </div>
                )}

                {showSol && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: '14px 16px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-surface-subtle)',
                      border: '1px solid var(--accent-emerald-border)',
                    }}
                  >
                    <div className="mono" style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent-emerald)', textTransform: 'uppercase', marginBottom: 6 }}>
                      Complete Derivation &amp; QR Insight
                    </div>
                    <MathMarkdown content={p.solution} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
