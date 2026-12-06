// Every byte that enters State (localStorage, backup files, CLI flags, calendar feeds) goes
// through these parsers. Unknown fields are dropped; invalid records are skipped, not repaired.
import { findUniversity } from './mytimetable.ts';
import { addMinutes, toMinutes } from './time.ts';
import { msg, type Lang } from './i18n/index.ts';
import {
  CATEGORIES, COLORS, EVENT_SOURCES, PRIORITIES,
  type AgendaEvent, type ChatMessage, type Course, type Exam, type Feed, type Note, type Result, type State, type Task,
} from './types.ts';

export const SCHEMA_VERSION = 2;
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
export const LIMITS = { courses: 50, events: 500, tasks: 500, exams: 100, notes: 200, messages: 100 } as const;

type Raw = Record<string, unknown>;
export const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const opt = (v: unknown, max: number): string | undefined => str(v, max) || undefined;
const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.some((x) => x === v);
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (isOneOf(list, v) ? v : fallback);
const isoDate = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const hhmm = (v: unknown): string => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const id = (v: unknown): string => str(v, 80) || crypto.randomUUID();

function list<T>(v: unknown, max: number, parse: (item: Raw) => T | null): T[] {
  const items: unknown[] = Array.isArray(v) ? v : [];
  return items.filter(isObj).map(parse).filter((x): x is T => x !== null).slice(0, max);
}

export function httpsUrl(v: unknown): string | undefined {
  try {
    const url = new URL(str(v, 2000));
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function parseCourse(v: Raw): Course | null {
  const code = str(v.code, 20);
  const name = str(v.name, 100);
  if (!code || !name) return null;
  return {
    id: id(v.id), code, name,
    color: oneOf(v.color, COLORS, 'indigo'),
    credits: num(v.credits, 1, 60, 5),
    currentGrade: num(v.currentGrade, 0, 100, 70),
    completedTopics: num(v.completedTopics, 0, 200, 0),
    totalTopics: num(v.totalTopics, 1, 200, 10),
  };
}

export function parseEvent(v: Raw): AgendaEvent | null {
  const title = str(v.title, 160);
  const date = isoDate(v.date);
  const startTime = hhmm(v.startTime);
  if (!title || !date || !startTime) return null;
  const end = hhmm(v.endTime);
  return {
    id: id(v.id), title, date, startTime,
    endTime: end && toMinutes(end) > toMinutes(startTime) ? end : addMinutes(startTime, 30),
    category: oneOf(v.category, CATEGORIES, 'personal'),
    source: v.source === 'teams' ? 'outlook' : oneOf(v.source, EVENT_SOURCES, 'manual'),
    externalId: opt(v.externalId, 200),
    joinUrl: httpsUrl(v.joinUrl),
    courseId: opt(v.courseId, 80),
    location: opt(v.location, 120),
    notes: opt(v.notes, 500),
  };
}

export function parseTask(v: Raw): Task | null {
  const title = str(v.title, 140);
  const dueDate = isoDate(v.dueDate);
  if (!title || !dueDate) return null;
  return {
    id: id(v.id), title, dueDate,
    subtitle: opt(v.subtitle, 200),
    courseId: opt(v.courseId, 80),
    externalId: opt(v.externalId, 200),
    priority: oneOf(v.priority, PRIORITIES, 'medium'),
    lockIn: v.lockIn === true,
    done: v.done === true,
  };
}

function parseExam(v: Raw): Exam | null {
  const title = str(v.title, 120);
  const date = isoDate(v.date);
  if (!title || !date) return null;
  const topics = list(v.topics, 50, (t) => {
    const label = str(t.label, 120);
    return label ? { id: id(t.id), label, done: t.done === true } : null;
  });
  return { id: id(v.id), title, date, courseId: opt(v.courseId, 80), time: hhmm(v.time) || '09:00', room: str(v.room, 60), topics };
}

function parseNote(v: Raw): Note | null {
  const title = str(v.title, 100);
  const content = str(v.content, 2000);
  if (!title || !content) return null;
  return { id: id(v.id), title, content, courseId: opt(v.courseId, 80), updatedAt: str(v.updatedAt, 40) };
}

function parseMessage(v: Raw): ChatMessage | null {
  const content = str(v.content, 8000);
  if (!content || (v.role !== 'user' && v.role !== 'assistant')) return null;
  return { id: id(v.id), role: v.role, content, modelLabel: opt(v.modelLabel, 80), timestamp: str(v.timestamp, 20) };
}

function parseFeed(v: Raw): Feed | null {
  const url = httpsUrl(v.url);
  const lastSync = opt(v.lastSync, 20);
  if (!url) return null;
  if (v.kind === 'mytimetable') {
    const university = findUniversity(str(v.university, 20))?.id;
    return university ? { kind: 'mytimetable', url, university, lastSync } : null;
  }
  return isOneOf(['canvas', 'portaal', 'google', 'outlook'] as const, v.kind) ? { kind: v.kind, url, lastSync } : null;
}

/** v1 model option IDs that were renamed or merged (issue 2: never drop a user's choice silently). */
const RENAMED_MODELS: Record<string, string> = {
  'claude-sonnet-4': 'claude-sonnet', 'claude-3-5-haiku': 'claude-haiku', 'gpt-4o-mini': 'gpt-4.1',
  'ollama-llama3.2': 'ollama', 'ollama-qwen2.5': 'ollama',
};

/** Schema v1 kept look/darkMode, aiSettings, aiMessages and one syncSettings blob. */
function migrateV1(v: Raw): Raw {
  if (!isObj(v.syncSettings) && !isObj(v.aiSettings)) return v;
  const s = isObj(v.syncSettings) ? v.syncSettings : {};
  const ai = isObj(v.aiSettings) ? v.aiSettings : {};
  const darkLooks: unknown[] = ['noir', 'editorial', 'arcade'];
  return {
    ...v,
    theme: v.darkMode === true || darkLooks.includes(v.look) ? 'dark' : 'light',
    ai: { modelId: typeof ai.selectedModelOptionId === 'string' ? (RENAMED_MODELS[ai.selectedModelOptionId] ?? ai.selectedModelOptionId) : undefined, customModel: ai.customModelId ?? (ai.selectedModelOptionId === 'ollama-qwen2.5' ? 'qwen2.5' : undefined), ollamaUrl: ai.ollamaUrl },
    messages: v.aiMessages,
    feeds: [
      { kind: 'mytimetable', url: s.mytimetableIcsUrl, university: s.mytimetableUniversity, lastSync: s.mytimetableLastSync },
      { kind: 'canvas', url: s.canvasIcsUrl, lastSync: s.canvasLastSync },
      { kind: 'portaal', url: s.portaalIcsUrl, lastSync: s.portaalLastSync },
      { kind: 'google', url: s.googleIcsUrl, lastSync: s.googleLastSync },
      { kind: 'outlook', url: s.outlookIcsUrl, lastSync: s.microsoftLastSync },
    ],
  };
}

export function parseState(raw: unknown): State {
  const v = migrateV1(isObj(raw) ? raw : {});
  const ai = isObj(v.ai) ? v.ai : {};
  return {
    userName: str(v.userName, 60) || 'Student',
    theme: v.theme === 'dark' ? 'dark' : 'light',
    lang: v.lang === 'nl' ? 'nl' : 'en',
    courses: list(v.courses, LIMITS.courses, parseCourse),
    events: list(v.events, LIMITS.events, parseEvent),
    tasks: list(v.tasks, LIMITS.tasks, parseTask),
    exams: list(v.exams, LIMITS.exams, parseExam),
    notes: list(v.notes, LIMITS.notes, parseNote),
    ai: { modelId: str(ai.modelId, 80) || 'local-brief', customModel: str(ai.customModel, 120), ollamaUrl: str(ai.ollamaUrl, 200) },
    messages: list(v.messages, 10_000, parseMessage).slice(-LIMITS.messages),
    feeds: list(v.feeds, 10, parseFeed),
  };
}

export const seedState = (): State => parseState({});

export const exportBackup = (state: State, now = new Date()): string =>
  JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data: state }, null, 2);

export function importBackup(json: string, lang: Lang = 'en'): Result<State> {
  const t = msg(lang).errors;
  if (json.length > MAX_BACKUP_BYTES) return { ok: false, error: t.backupTooBig };
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: t.backupJson };
  }
  const version = isObj(parsed) ? parsed.schemaVersion : undefined;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    return { ok: false, error: t.backupNewer(version) };
  }
  const data = isObj(parsed) && isObj(parsed.data) ? parsed.data : parsed;
  if (!isObj(data) || !Array.isArray(data.courses) || !Array.isArray(data.events) || !Array.isArray(data.tasks)) {
    return { ok: false, error: t.backupShape };
  }
  return { ok: true, value: parseState(data) };
}
