export type LookTheme =
  | 'natural'
  | 'noir'
  | 'notebook'
  | 'editorial'
  | 'japandi'
  | 'riviera'
  | 'seventies'
  | 'arcade';

export type TabId = 'home' | 'agenda' | 'study' | 'courses' | 'tasks' | 'ai' | 'sync';

export type EventSource = 'manual' | 'google' | 'outlook' | 'teams' | 'portaal' | 'canvas' | 'mytimetable';

export interface SyncSettings {
  googleClientId: string;
  googleCalendarId: string;
  googleIcsUrl: string;
  googleConnected: boolean;
  googleLastSync?: string;

  microsoftClientId: string;
  microsoftTenantId: string;
  outlookIcsUrl: string;
  microsoftConnected: boolean;
  microsoftLastSync?: string;

  portaalIcsUrl: string;
  portaalLastSync?: string;

  canvasIcsUrl: string;
  canvasLastSync?: string;

  /** MyTimetable (Dutch universities): university id from src/modules/mytimetable */
  mytimetableUniversity: string;
  mytimetableIcsUrl: string;
  mytimetableLastSync?: string;
}

export type CourseColor = 'indigo' | 'violet' | 'emerald' | 'amber' | 'rose' | 'sky';

export type AIProviderId = 'local' | 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'ollama';

export interface AIModelOption {
  id: string;
  label: string;
  provider: AIProviderId;
  providerName: string;
  modelId: string;
  badge: string;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelLabel?: string;
  timestamp: string;
}

export interface AISettings {
  selectedModelOptionId: string;
  customModelId: string;
  ollamaUrl: string;
  apiKeys: Partial<Record<AIProviderId, string>>;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  instructor: string;
  room: string;
  schedule: string;
  color: CourseColor;
  credits: number;
  currentGrade: number; // percentage 0-100
  targetGrade: number;
  completedTopics: number;
  totalTopics: number;
}

export interface AgendaEvent {
  id: string;
  title: string;
  /** ISO date string YYYY-MM-DD */
  date: string;
  /** 24h HH:MM */
  startTime: string;
  /** 24h HH:MM */
  endTime: string;
  category: 'class' | 'study' | 'deadline' | 'personal' | 'work';
  source?: EventSource;
  externalId?: string;
  joinUrl?: string;
  courseId?: string;
  location?: string;
  notes?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  subtitle?: string;
  courseId?: string;
  externalId?: string;
  /** ISO date string YYYY-MM-DD */
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  lockIn: boolean;
  done: boolean;
  score: number;
}

export interface ExamItem {
  id: string;
  title: string;
  courseId: string;
  /** ISO date string YYYY-MM-DD */
  date: string;
  time: string;
  room: string;
  topics: { id: string; label: string; done: boolean }[];
}

export interface StudyNote {
  id: string;
  title: string;
  courseId?: string;
  content: string;
  updatedAt: string;
}

export interface DashboardState {
  userName: string;
  semesterLabel: string;
  look: LookTheme;
  darkMode: boolean;
  quoteIndex: number;
  studyStreakDays: number;
  focusMinutesToday: number;
  courses: Course[];
  events: AgendaEvent[];
  tasks: TaskItem[];
  exams: ExamItem[];
  notes: StudyNote[];
  aiSettings: AISettings;
  aiMessages: AIChatMessage[];
  syncSettings: SyncSettings;
}
