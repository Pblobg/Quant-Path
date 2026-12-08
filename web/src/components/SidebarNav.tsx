import { useEffect, useMemo } from 'react';
import {
  Award,
  BarChart3,
  Check,
  FileText,
  FolderGit2,
  Moon,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import type { CourseModule } from '../types/course';

export type MainView = 'module' | 'projects' | 'capstone' | 'interview' | 'cv';

interface SidebarNavProps {
  activeView: MainView;
  activeModuleId: string;
  modules: CourseModule[];
  completedModules: string[];
  quizCorrectCount: number;
  totalQuizzes: number;
  masteredInterviewCount: number;
  totalInterviews: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSelectModule: (moduleId: string) => void;
  onSelectView: (view: MainView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function SidebarNav({
  activeView,
  activeModuleId,
  modules,
  completedModules,
  quizCorrectCount,
  totalQuizzes,
  masteredInterviewCount,
  totalInterviews,
  theme,
  onToggleTheme,
  onSelectModule,
  onSelectView,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const validCompletedSet = useMemo(() => {
    const activeIds = new Set(modules.map((m) => m.id));
    return new Set(completedModules.filter((id) => activeIds.has(id)));
  }, [modules, completedModules]);

  const completedCount = validCompletedSet.size;
  const completionPct =
    modules.length > 0 ? Math.round((completedCount / modules.length) * 100) : 0;

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {mobileOpen && (
        <div className="mobile-backdrop" aria-hidden="true" onClick={onCloseMobile} />
      )}
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary Navigation">
        <div className="sidebar-header">
          <div className="brand-row">
            <div className="brand-mark">
              <div className="brand-icon">QP</div>
              <div>
                <div className="brand-title">QuantPath</div>
                <div className="brand-subtitle">Physics → Quant Research</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="theme-toggle-btn"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              {mobileOpen && (
                <button
                  type="button"
                  className="theme-toggle-btn"
                  onClick={onCloseMobile}
                  aria-label="Close navigation menu"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="sidebar-progress">
            <div className="progress-header">
              <span>Course Progress</span>
              <span className="mono tabular-nums" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {completedCount}/{modules.length} ({completionPct}%)
              </span>
            </div>
            <div className="progress-bar-track">
              <div className="progress-bar-fill" style={{ width: `${completionPct}%` }} />
            </div>
            <div
              className="mono tabular-nums"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 7,
                fontSize: 10.5,
                color: 'var(--text-faint)',
              }}
            >
              <span>Quizzes: {quizCorrectCount}/{totalQuizzes}</span>
              <span>Arena: {masteredInterviewCount}/{totalInterviews}</span>
            </div>
          </div>
        </div>

        {/* Curriculum Modules */}
        <div className="sidebar-section">
          <div className="sidebar-section-label">Curriculum (Modules 1–6)</div>
          {modules.map((mod) => {
            const isActive = activeView === 'module' && activeModuleId === mod.id;
            const isDone = validCompletedSet.has(mod.id);
            const shortMeasure =
              mod.measureTag === 'Both P & Q' ? 'P & Q' : mod.measureTag.split(' ')[0];
            return (
              <button
                key={mod.id}
                type="button"
                className={`nav-item nav-item-module ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onSelectModule(mod.id);
                  onCloseMobile();
                }}
              >
                <span className={`module-num-badge ${isDone ? 'completed' : ''}`}>
                  {isDone ? <Check size={12} /> : `0${mod.number}`}
                </span>
                <span className="nav-item-text">
                  <span className="nav-item-title">{mod.shortTitle}</span>
                  <span className="nav-item-sub">
                    {shortMeasure} · {mod.estimatedHours}h
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Research & Career Views */}
        <div className="sidebar-section">
          <div className="sidebar-section-label">Research &amp; Career</div>

          <button
            type="button"
            className={`nav-item ${activeView === 'projects' ? 'active' : ''}`}
            onClick={() => {
              onSelectView('projects');
              onCloseMobile();
            }}
          >
            <FolderGit2 size={16} />
            <span style={{ flex: 1 }}>Projects &amp; Python Lab</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeView === 'capstone' ? 'active' : ''}`}
            onClick={() => {
              onSelectView('capstone');
              onCloseMobile();
            }}
          >
            <BarChart3 size={16} />
            <span style={{ flex: 1 }}>Capstone Tearsheet</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeView === 'interview' ? 'active' : ''}`}
            onClick={() => {
              onSelectView('interview');
              onCloseMobile();
            }}
          >
            <Award size={16} />
            <span style={{ flex: 1 }}>QR Interview Arena</span>
            <span className="badge" style={{ padding: '1px 6px', fontSize: 10 }}>
              {masteredInterviewCount}/{totalInterviews}
            </span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeView === 'cv' ? 'active' : ''}`}
            onClick={() => {
              onSelectView('cv');
              onCloseMobile();
            }}
          >
            <FileText size={16} />
            <span style={{ flex: 1 }}>CV &amp; Career Playbook</span>
          </button>
        </div>

        <div className="sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <Terminal size={13} color="var(--accent-cyan)" />
            <span className="mono" style={{ color: 'var(--text-secondary)' }}>
              quantlab/ CLI Ready
            </span>
          </div>
          <span>6 Live Simulators · KaTeX Monograph</span>
        </div>
      </aside>
    </>
  );
}
