export const EVENT_SOURCES = ['manual', 'google', 'outlook', 'portaal', 'canvas', 'mytimetable'] as const;
export const CATEGORIES = ['class', 'study', 'deadline', 'personal', 'work'] as const;
export const PRIORITIES = ['high', 'medium', 'low'] as const;
export const COLORS = ['indigo', 'violet', 'emerald', 'amber', 'rose', 'sky'] as const;
export const THEMES = ['light', 'dark', 'ocean', 'forest', 'sunset', 'lavender', 'midnight', 'espresso'] as const;
/** Themes built on the dark palette (dark UI chrome, dark toasts). */
export const DARK_THEMES: ReadonlySet<string> = new Set(['dark', 'midnight', 'espresso']);

export type EventSource = (typeof EVENT_SOURCES)[number];
export type Category = (typeof CATEGORIES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type CourseColor = (typeof COLORS)[number];
export type Theme = (typeof THEMES)[number];

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export interface Course {
  id: string;
  code: string;
  name: string;
  color: CourseColor;
  credits: number;
  currentGrade: number;
  completedTopics: number;
  totalTopics: number;
}

export interface AgendaEvent {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, always before endTime unless startTime is 23:59 */
  startTime: string;
  endTime: string;
  category: Category;
  source: EventSource;
  externalId?: string | undefined;
  joinUrl?: string | undefined;
  courseId?: string | undefined;
  location?: string | undefined;
  notes?: string | undefined;
}

export interface Task {
  id: string;
  title: string;
  subtitle?: string | undefined;
  courseId?: string | undefined;
  externalId?: string | undefined;
  dueDate: string;
  priority: Priority;
  lockIn: boolean;
  done: boolean;
}

export interface Exam {
  id: string;
  title: string;
  courseId?: string | undefined;
  date: string;
  time: string;
  room: string;
  topics: { id: string; label: string; done: boolean }[];
}

export interface Note {
  id: string;
  title: string;
  courseId?: string | undefined;
  content: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelLabel?: string | undefined;
  timestamp: string;
}

/** A saved calendar feed. MyTimetable links are tied to one university. */
export type Feed =
  | { kind: 'mytimetable'; url: string; university: string; lastSync?: string | undefined }
  | { kind: 'canvas' | 'portaal' | 'google' | 'outlook'; url: string; lastSync?: string | undefined };
export type FeedKind = Feed['kind'];

export interface AISettings {
  modelId: string;
  customModel: string;
  ollamaUrl: string;
}

export interface State {
  userName: string;
  theme: Theme;
  courses: Course[];
  events: AgendaEvent[];
  tasks: Task[];
  exams: Exam[];
  notes: Note[];
  ai: AISettings;
  messages: ChatMessage[];
  feeds: Feed[];
}

/** What a calendar import produces before it is merged into State. */
export interface Imported {
  events: AgendaEvent[];
  courses: Course[];
}
