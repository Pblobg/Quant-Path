import { useEffect, useMemo, useState } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { COURSE_MODULES, COURSE_PROJECTS, INTERVIEW_PROBLEMS } from './content';
import { SidebarNav, type MainView } from './components/SidebarNav';
import { ModuleView } from './components/ModuleView';
import { ProjectsExplorer } from './components/ProjectsExplorer';
import { CapstoneDashboard } from './components/CapstoneDashboard';
import { InterviewArena } from './components/InterviewArena';
import { CvPlaybook } from './components/CvPlaybook';
import { ErrorBoundary } from './components/ErrorBoundary';

const STORAGE_KEYS = {
  theme: 'quantpath_theme_v1',
  completedModules: 'quantpath_completed_modules_v1',
  quizAnswers: 'quantpath_quiz_answers_v1',
  masteredInterviews: 'quantpath_mastered_interviews_v1',
};

function loadStringArray(key: string, allowedIds: Set<string>): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((item): item is string => typeof item === 'string' && allowedIds.has(item)))
    );
  } catch {
    return [];
  }
}

function loadQuizAnswers(key: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

const VALID_MODULE_IDS = new Set(COURSE_MODULES.map((m) => m.id));
const VALID_INTERVIEW_IDS = new Set(INTERVIEW_PROBLEMS.map((p) => p.id));

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.theme);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [activeView, setActiveView] = useState<MainView>('module');
  const [activeModuleId, setActiveModuleId] = useState<string>(COURSE_MODULES[0]?.id ?? 'module-1');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [completedModules, setCompletedModules] = useState<string[]>(() =>
    loadStringArray(STORAGE_KEYS.completedModules, VALID_MODULE_IDS)
  );
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>(() =>
    loadQuizAnswers(STORAGE_KEYS.quizAnswers)
  );
  const [masteredInterviews, setMasteredInterviews] = useState<string[]>(() =>
    loadStringArray(STORAGE_KEYS.masteredInterviews, VALID_INTERVIEW_IDS)
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.completedModules, JSON.stringify(completedModules));
    } catch {
      // ignore
    }
  }, [completedModules]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.quizAnswers, JSON.stringify(quizAnswers));
    } catch {
      // ignore
    }
  }, [quizAnswers]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.masteredInterviews, JSON.stringify(masteredInterviews));
    } catch {
      // ignore
    }
  }, [masteredInterviews]);

  const activeModuleIndex = Math.max(
    0,
    COURSE_MODULES.findIndex((m) => m.id === activeModuleId)
  );
  const activeModule = COURSE_MODULES[activeModuleIndex] ?? COURSE_MODULES[0];

  const { totalQuizzes, quizCorrectCount } = useMemo(() => {
    let total = 0;
    let correct = 0;
    for (const mod of COURSE_MODULES) {
      for (const q of mod.quizzes) {
        total++;
        if (quizAnswers[q.id] === q.correctIndex) correct++;
      }
    }
    return { totalQuizzes: total, quizCorrectCount: correct };
  }, [quizAnswers]);

  const handleToggleModuleComplete = (moduleId: string) => {
    setCompletedModules((prev) =>
      prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [...prev, moduleId]
    );
  };

  const handleAnswerQuiz = (quizId: string, optionIndex: number) => {
    setQuizAnswers((prev) => ({ ...prev, [quizId]: optionIndex }));
  };

  const handleResetModuleQuizzes = (quizIds: string[]) => {
    setQuizAnswers((prev) => {
      const next = { ...prev };
      for (const id of quizIds) delete next[id];
      return next;
    });
  };

  const handleToggleMastered = (problemId: string) => {
    setMasteredInterviews((prev) =>
      prev.includes(problemId) ? prev.filter((id) => id !== problemId) : [...prev, problemId]
    );
  };

  const selectModuleByIndex = (idx: number) => {
    const mod = COURSE_MODULES[idx];
    if (!mod) return;
    setActiveModuleId(mod.id);
    setActiveView('module');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      {/* Mobile top bar */}
      <div className="mobile-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={16} />
          </button>
          <span style={{ fontWeight: 700, fontSize: 15 }}>QuantPath</span>
        </div>
        <button
          type="button"
          className="theme-toggle-btn"
          onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>

      <SidebarNav
        activeView={activeView}
        activeModuleId={activeModuleId}
        modules={COURSE_MODULES}
        completedModules={completedModules}
        quizCorrectCount={quizCorrectCount}
        totalQuizzes={totalQuizzes}
        masteredInterviewCount={masteredInterviews.length}
        totalInterviews={INTERVIEW_PROBLEMS.length}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSelectModule={(id) => {
          setActiveModuleId(id);
          setActiveView('module');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectView={(view) => {
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <main className="main-content">
        <div className="content-container">
          <ErrorBoundary resetKey={`${activeView}:${activeModuleId}`}>
            {activeView === 'module' && activeModule && (
              <ModuleView
                module={activeModule}
                isCompleted={completedModules.includes(activeModule.id)}
                onToggleComplete={handleToggleModuleComplete}
                quizAnswers={quizAnswers}
                onAnswerQuiz={handleAnswerQuiz}
                onResetModuleQuizzes={handleResetModuleQuizzes}
                hasPrev={activeModuleIndex > 0}
                hasNext={activeModuleIndex < COURSE_MODULES.length - 1}
                onPrev={() => selectModuleByIndex(activeModuleIndex - 1)}
                onNext={() => selectModuleByIndex(activeModuleIndex + 1)}
              />
            )}

            {activeView === 'projects' && <ProjectsExplorer projects={COURSE_PROJECTS} />}
            {activeView === 'capstone' && (
              <ErrorBoundary title="Capstone Tearsheet failed to render">
                <CapstoneDashboard />
              </ErrorBoundary>
            )}
            {activeView === 'interview' && (
              <InterviewArena
                problems={INTERVIEW_PROBLEMS}
                masteredIds={masteredInterviews}
                onToggleMastered={handleToggleMastered}
              />
            )}
            {activeView === 'cv' && <CvPlaybook projects={COURSE_PROJECTS} />}
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
