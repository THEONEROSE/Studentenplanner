import { findUniversity } from '../modules/mytimetable/index.mjs';
import {
  AIChatMessage,
  AgendaEvent,
  Course,
  CourseColor,
  DashboardState,
  EventSource,
  ExamItem,
  LookTheme,
  StudyNote,
  TaskItem,
} from '../types';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB max for .ics / .json uploads
export const CURRENT_SCHEMA_VERSION = 1;

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}

const ALLOWED_LOOKS = new Set<LookTheme>([
  'natural',
  'noir',
  'notebook',
  'editorial',
  'japandi',
  'riviera',
  'seventies',
  'arcade',
]);

const ALLOWED_COURSE_COLORS = new Set<CourseColor>([
  'indigo',
  'violet',
  'emerald',
  'amber',
  'rose',
  'sky',
]);

const ALLOWED_EVENT_SOURCES = new Set<EventSource>([
  'manual',
  'google',
  'outlook',
  'teams',
  'portaal',
  'canvas',
  'mytimetable',
]);

const ALLOWED_EVENT_CATEGORIES = new Set<AgendaEvent['category']>([
  'class',
  'study',
  'deadline',
  'personal',
  'work',
]);

const ALLOWED_PRIORITIES = new Set<TaskItem['priority']>(['high', 'medium', 'low']);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^\d{2}:\d{2}$/;

export function sanitizeHttpsUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function sanitizeOllamaUrl(raw?: string): string {
  const fallback = 'http://localhost:11434';
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = new URL(raw.trim());
    const isLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocal)) {
      return parsed.toString().replace(/\/$/, '');
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function createPortableBackup(state: DashboardState): string {
  const safePayload = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      ...state,
      aiSettings: {
        ...state.aiSettings,
        apiKeys: {},
      },
      syncSettings: {
        ...state.syncSettings,
        googleConnected: false,
        microsoftConnected: false,
      },
    },
  };
  return JSON.stringify(safePayload, null, 2);
}

function safeJsonParse(rawJson: string): unknown {
  return JSON.parse(rawJson, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}

function asTrimmedString(val: unknown, maxLen: number, fallback = ''): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : fallback;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.min(max, Math.max(min, val))
    : fallback;
}

const LEGACY_SAMPLE_COURSE_IDS = new Set([
  'cs204',
  'math210',
  'econ105',
  'hum118',
  'ict204',
  'wis210',
  'ned201',
  'bur105',
]);

function validateCourses(raw: unknown): Course[] {
  if (!Array.isArray(raw)) return [];
  const out: Course[] = [];
  for (const item of raw.slice(0, 50)) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    if (typeof c.id === 'string' && LEGACY_SAMPLE_COURSE_IDS.has(c.id)) continue;
    const code = asTrimmedString(c.code, 20);
    const name = asTrimmedString(c.name, 100);
    if (!code || !name) continue;
    const color = ALLOWED_COURSE_COLORS.has(c.color as CourseColor)
      ? (c.color as CourseColor)
      : 'indigo';
    out.push({
      id: asTrimmedString(c.id, 80) || createUuid(),
      code,
      name,
      instructor: asTrimmedString(c.instructor, 80, 'TBA'),
      room: asTrimmedString(c.room, 60, 'TBA'),
      schedule: asTrimmedString(c.schedule, 80, 'Flexible'),
      color,
      credits: clampNum(c.credits, 1, 20, 3),
      currentGrade: clampNum(c.currentGrade, 0, 100, 85),
      targetGrade: clampNum(c.targetGrade, 0, 100, 90),
      completedTopics: clampNum(c.completedTopics, 0, 200, 0),
      totalTopics: clampNum(c.totalTopics, 1, 200, 10),
    });
  }
  return out;
}

function validateEvents(raw: unknown): AgendaEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: AgendaEvent[] = [];
  for (const item of raw.slice(0, 500)) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    // Strip built-in demo agenda events (ev-1 .. ev-13) from previously saved localStorage
    if (typeof e.id === 'string' && /^ev-([1-9]|1[0-3])$/.test(e.id)) continue;
    const title = asTrimmedString(e.title, 120);
    const date = typeof e.date === 'string' && ISO_DATE_RE.test(e.date) ? e.date : '';
    const startTime = typeof e.startTime === 'string' && HHMM_RE.test(e.startTime) ? e.startTime : '';
    const endTime = typeof e.endTime === 'string' && HHMM_RE.test(e.endTime) ? e.endTime : startTime;
    if (!title || !date || !startTime) continue;

    // Drop legacy removed sources (e.g., whatsapp) safely
    if (typeof e.source === 'string' && e.source === 'whatsapp') continue;
    const source = ALLOWED_EVENT_SOURCES.has(e.source as EventSource)
      ? (e.source as EventSource)
      : undefined;
    const category = ALLOWED_EVENT_CATEGORIES.has(e.category as AgendaEvent['category'])
      ? (e.category as AgendaEvent['category'])
      : 'personal';

    out.push({
      id: asTrimmedString(e.id, 80) || createUuid(),
      title,
      date,
      startTime,
      endTime,
      category,
      source,
      externalId: asTrimmedString(e.externalId, 200) || undefined,
      joinUrl: sanitizeHttpsUrl(typeof e.joinUrl === 'string' ? e.joinUrl : undefined),
      courseId: asTrimmedString(e.courseId, 80) || undefined,
      location: asTrimmedString(e.location, 100) || undefined,
      notes: asTrimmedString(e.notes, 400) || undefined,
    });
  }
  return out;
}

function validateTasks(raw: unknown): TaskItem[] {
  if (!Array.isArray(raw)) return [];
  const out: TaskItem[] = [];
  for (const item of raw.slice(0, 500)) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    if (typeof t.id === 'string' && /^t-[1-6]$/.test(t.id)) continue;
    const title = asTrimmedString(t.title, 140);
    const dueDate = typeof t.dueDate === 'string' && ISO_DATE_RE.test(t.dueDate) ? t.dueDate : '';
    if (!title || !dueDate) continue;
    const priority = ALLOWED_PRIORITIES.has(t.priority as TaskItem['priority'])
      ? (t.priority as TaskItem['priority'])
      : 'medium';
    out.push({
      id: asTrimmedString(t.id, 80) || createUuid(),
      title,
      subtitle: asTrimmedString(t.subtitle, 200) || undefined,
      courseId: asTrimmedString(t.courseId, 80) || undefined,
      externalId: asTrimmedString(t.externalId, 200) || undefined,
      dueDate,
      priority,
      lockIn: Boolean(t.lockIn),
      done: Boolean(t.done),
      score: clampNum(t.score, 0, 100, 20),
    });
  }
  return out;
}

function validateExams(raw: unknown): ExamItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ExamItem[] = [];
  for (const item of raw.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue;
    const ex = item as Record<string, unknown>;
    if (typeof ex.id === 'string' && /^ex-[1-3]$/.test(ex.id)) continue;
    const title = asTrimmedString(ex.title, 120);
    const date = typeof ex.date === 'string' && ISO_DATE_RE.test(ex.date) ? ex.date : '';
    if (!title || !date) continue;
    const rawTopics = Array.isArray(ex.topics) ? ex.topics : [];
    const topics = rawTopics
      .slice(0, 50)
      .filter((tp): tp is Record<string, unknown> => Boolean(tp && typeof tp === 'object'))
      .map((tp) => ({
        id: asTrimmedString(tp.id, 80) || createUuid(),
        label: asTrimmedString(tp.label, 120),
        done: Boolean(tp.done),
      }))
      .filter((tp) => tp.label.length > 0);

    out.push({
      id: asTrimmedString(ex.id, 80) || createUuid(),
      title,
      courseId: asTrimmedString(ex.courseId, 80),
      date,
      time: typeof ex.time === 'string' && HHMM_RE.test(ex.time) ? ex.time : '09:00',
      room: asTrimmedString(ex.room, 60, 'TBA'),
      topics,
    });
  }
  return out;
}

function validateNotes(raw: unknown): StudyNote[] {
  if (!Array.isArray(raw)) return [];
  const out: StudyNote[] = [];
  for (const item of raw.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    if (typeof n.id === 'string' && /^n-[1-2]$/.test(n.id)) continue;
    const title = asTrimmedString(n.title, 100);
    const content = asTrimmedString(n.content, 1000);
    if (!title || !content) continue;
    out.push({
      id: asTrimmedString(n.id, 80) || createUuid(),
      title,
      courseId: asTrimmedString(n.courseId, 80) || undefined,
      content,
      updatedAt: asTrimmedString(n.updatedAt, 40, 'Saved'),
    });
  }
  return out;
}

function validateAiMessages(raw: unknown): AIChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: AIChatMessage[] = [];
  for (const item of raw.slice(-100)) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const role = m.role === 'user' || m.role === 'assistant' ? m.role : null;
    const content = asTrimmedString(m.content, 4000);
    if (!role || !content) continue;
    out.push({
      id: asTrimmedString(m.id, 80) || createUuid(),
      role,
      content,
      modelLabel: asTrimmedString(m.modelLabel, 80) || undefined,
      timestamp: asTrimmedString(m.timestamp, 20, ''),
    });
  }
  return out;
}

/**
 * Runtime-validates and sanitizes any DashboardState candidate (from backup file or localStorage).
 */
export function validateDashboardCandidate(
  candidate: Record<string, unknown>,
  fallbackSeed: DashboardState,
  sessionApiKeys: DashboardState['aiSettings']['apiKeys'] = {}
): DashboardState {
  const rawAi =
    candidate.aiSettings && typeof candidate.aiSettings === 'object'
      ? (candidate.aiSettings as Record<string, unknown>)
      : {};
  const rawSync =
    candidate.syncSettings && typeof candidate.syncSettings === 'object'
      ? (candidate.syncSettings as Record<string, unknown>)
      : {};

  const candidateLook = candidate.look as LookTheme;

  return {
    ...fallbackSeed,
    userName: asTrimmedString(candidate.userName, 60, fallbackSeed.userName) || fallbackSeed.userName,
    semesterLabel: asTrimmedString(candidate.semesterLabel, 80, fallbackSeed.semesterLabel),
    look: ALLOWED_LOOKS.has(candidateLook) ? candidateLook : fallbackSeed.look,
    darkMode: typeof candidate.darkMode === 'boolean' ? candidate.darkMode : fallbackSeed.darkMode,
    quoteIndex: clampNum(candidate.quoteIndex, 0, 1000, 0),
    studyStreakDays: clampNum(candidate.studyStreakDays, 0, 3650, 0),
    focusMinutesToday: clampNum(candidate.focusMinutesToday, 0, 1440, 0),
    courses: validateCourses(candidate.courses),
    events: validateEvents(candidate.events),
    tasks: validateTasks(candidate.tasks),
    exams: Array.isArray(candidate.exams) ? validateExams(candidate.exams) : fallbackSeed.exams,
    notes: Array.isArray(candidate.notes) ? validateNotes(candidate.notes) : fallbackSeed.notes,
    aiSettings: {
      selectedModelOptionId: asTrimmedString(
        rawAi.selectedModelOptionId,
        80,
        fallbackSeed.aiSettings.selectedModelOptionId
      ),
      customModelId: asTrimmedString(rawAi.customModelId, 120, ''),
      ollamaUrl: sanitizeOllamaUrl(typeof rawAi.ollamaUrl === 'string' ? rawAi.ollamaUrl : undefined),
      apiKeys:
        sessionApiKeys && typeof sessionApiKeys === 'object' && !Array.isArray(sessionApiKeys)
          ? Object.fromEntries(
              Object.entries(sessionApiKeys).filter(
                (entry): entry is [string, string] => typeof entry[1] === 'string'
              )
            )
          : {},
    },
    aiMessages: validateAiMessages(candidate.aiMessages),
    syncSettings: {
      googleClientId: asTrimmedString(rawSync.googleClientId, 200, ''),
      googleCalendarId: asTrimmedString(rawSync.googleCalendarId, 200, 'primary') || 'primary',
      googleIcsUrl:
        sanitizeHttpsUrl(typeof rawSync.googleIcsUrl === 'string' ? rawSync.googleIcsUrl : undefined) ?? '',
      googleConnected: false,
      googleLastSync: asTrimmedString(rawSync.googleLastSync, 20) || undefined,
      microsoftClientId: asTrimmedString(rawSync.microsoftClientId, 200, ''),
      microsoftTenantId: asTrimmedString(rawSync.microsoftTenantId, 100, 'common') || 'common',
      outlookIcsUrl:
        sanitizeHttpsUrl(typeof rawSync.outlookIcsUrl === 'string' ? rawSync.outlookIcsUrl : undefined) ?? '',
      microsoftConnected: false,
      microsoftLastSync: asTrimmedString(rawSync.microsoftLastSync, 20) || undefined,
      portaalIcsUrl:
        sanitizeHttpsUrl(typeof rawSync.portaalIcsUrl === 'string' ? rawSync.portaalIcsUrl : undefined) ?? '',
      portaalLastSync: asTrimmedString(rawSync.portaalLastSync, 20) || undefined,
      canvasIcsUrl:
        sanitizeHttpsUrl(typeof rawSync.canvasIcsUrl === 'string' ? rawSync.canvasIcsUrl : undefined) ?? '',
      canvasLastSync: asTrimmedString(rawSync.canvasLastSync, 20) || undefined,
      mytimetableUniversity: findUniversity(asTrimmedString(rawSync.mytimetableUniversity, 20))?.id ?? '',
      mytimetableIcsUrl:
        sanitizeHttpsUrl(typeof rawSync.mytimetableIcsUrl === 'string' ? rawSync.mytimetableIcsUrl : undefined) ?? '',
      mytimetableLastSync: asTrimmedString(rawSync.mytimetableLastSync, 20) || undefined,
    },
  };
}

export function parsePortableBackup(
  rawJson: string,
  fallbackSeed: DashboardState
): DashboardState {
  if (rawJson.length > MAX_UPLOAD_BYTES) {
    throw new Error('Backup file exceeds 2 MB limit.');
  }

  const parsed = safeJsonParse(rawJson) as Record<string, unknown> | null;
  if (
    parsed &&
    typeof parsed.schemaVersion === 'number' &&
    parsed.schemaVersion > CURRENT_SCHEMA_VERSION
  ) {
    throw new Error(
      `Unsupported backup schemaVersion (${parsed.schemaVersion}). Please update StudentPlanner first.`
    );
  }

  const candidate = (parsed?.data ?? parsed) as Record<string, unknown> | null;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    !Array.isArray(candidate.courses) ||
    !Array.isArray(candidate.tasks) ||
    !Array.isArray(candidate.events)
  ) {
    throw new Error('Invalid backup file: missing courses, tasks, or events.');
  }

  return validateDashboardCandidate(candidate, fallbackSeed, {});
}
