export type SimulatorId =
  | 'stylized-facts'
  | 'delta-hedging'
  | 'ou-kalman'
  | 'rmt-spectrum'
  | 'ml-purged-cv'
  | 'almgren-chriss';

export interface PhysicsBridge {
  physicsConcept: string;
  physicsEquationLatex: string;
  quantConcept: string;
  quantEquationLatex: string;
  whereAnalogyBreaks: string;
}

export interface LessonSection {
  id: string;
  title: string;
  markdownAndMath: string;
  keyFormulas?: { label: string; latex: string; intuition: string }[];
  pitfallCallout?: { title: string; body: string };
  pythonSnippet?: { title: string; code: string; explanation: string };
}

export interface QuizQuestion {
  id: string;
  difficulty: 'Conceptual' | 'Derivation' | 'QR Interview';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CodeLabTask {
  id: string;
  title: string;
  repoPath: string;
  objective: string;
  starterCode: string;
  solutionCode: string;
  mathHintLatex: string;
  verificationCommand: string;
}

export interface CourseModule {
  id: string;
  number: number;
  shortTitle: string;
  title: string;
  subtitle: string;
  estimatedHours: number;
  measureTag: 'P-Measure (Alpha)' | 'Q-Measure (Pricing)' | 'Both P & Q' | 'Execution & Career';
  simulatorId: SimulatorId;
  simulatorBrief: string;
  physicsBridge: PhysicsBridge;
  sections: LessonSection[];
  quizzes: QuizQuestion[];
  codeLab: CodeLabTask;
}

export interface ProjectSpec {
  id: string;
  badge: 'Mini-Project 1' | 'Mini-Project 2' | 'Mini-Project 3' | 'CV Capstone';
  title: string;
  subtitle: string;
  cvReady: boolean;
  repoDir: string;
  runCommand: string;
  testCommand: string;
  physicsPrerequisites: string[];
  quantSkills: string[];
  problemStatement: string;
  mathematicalFormulationLatex: string;
  implementationSteps: string[];
  cvBullets: string[];
  interviewDefenseQuestions: { question: string; answer: string }[];
}

export interface InterviewProblem {
  id: string;
  category: 'Stochastic Calculus' | 'Linear Algebra & RMT' | 'Statistics & Alpha' | 'ML in Finance' | 'Market Microstructure';
  firmStyle: string;
  title: string;
  question: string;
  hint: string;
  solution: string;
}
