import { DashboardState, LookTheme } from '../types';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB max for .ics / .json uploads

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

/**
 * Allows only safe https:// URLs for external links (blocks javascript:, data:, file:, etc.)
 */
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

/**
 * Allows localhost/127.0.0.1 http or any https URL for Ollama endpoints.
 */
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

/**
 * Produces a portable JSON backup of the dashboard that strips all API keys by default.
 */
export function createPortableBackup(state: DashboardState): string {
  const safePayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: {
      ...state,
      aiSettings: {
        ...state.aiSettings,
        apiKeys: {}, // Never export secret API keys in portable files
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

/**
 * Validates and sanitizes an imported backup file before merging into state.
 */
export function parsePortableBackup(
  rawJson: string,
  fallbackSeed: DashboardState
): DashboardState {
  if (rawJson.length > MAX_UPLOAD_BYTES) {
    throw new Error('Backup file exceeds 2 MB limit.');
  }

  const parsed = safeJsonParse(rawJson) as Record<string, unknown> | null;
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

  const safeEvents = candidate.events
    .slice(0, 500)
    .filter((e: unknown) => e && typeof e === 'object')
    .map((e: Record<string, unknown>) => ({
      ...e,
      joinUrl: sanitizeHttpsUrl(typeof e.joinUrl === 'string' ? e.joinUrl : undefined),
    })) as DashboardState['events'];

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
    quoteIndex: typeof candidate.quoteIndex === 'number' ? candidate.quoteIndex : 0,
    studyStreakDays:
      typeof candidate.studyStreakDays === 'number' ? Math.max(0, candidate.studyStreakDays) : 0,
    focusMinutesToday:
      typeof candidate.focusMinutesToday === 'number'
        ? Math.max(0, candidate.focusMinutesToday)
        : 0,
    courses: candidate.courses.slice(0, 50) as DashboardState['courses'],
    events: safeEvents,
    tasks: candidate.tasks.slice(0, 500) as DashboardState['tasks'],
    exams: Array.isArray(candidate.exams)
      ? (candidate.exams.slice(0, 100) as DashboardState['exams'])
      : fallbackSeed.exams,
    notes: Array.isArray(candidate.notes)
      ? (candidate.notes.slice(0, 200) as DashboardState['notes'])
      : fallbackSeed.notes,
    aiSettings: {
      selectedModelOptionId: asTrimmedString(
        rawAi.selectedModelOptionId,
        80,
        fallbackSeed.aiSettings.selectedModelOptionId
      ),
      customModelId: asTrimmedString(rawAi.customModelId, 120, ''),
      ollamaUrl: sanitizeOllamaUrl(typeof rawAi.ollamaUrl === 'string' ? rawAi.ollamaUrl : undefined),
      apiKeys: {}, // Never import API keys from an external file
    },
    aiMessages: Array.isArray(candidate.aiMessages)
      ? (candidate.aiMessages.slice(-100) as DashboardState['aiMessages'])
      : [],
    syncSettings: {
      googleClientId: asTrimmedString(rawSync.googleClientId, 200, ''),
      googleCalendarId: asTrimmedString(rawSync.googleCalendarId, 200, 'primary') || 'primary',
      googleIcsUrl: sanitizeHttpsUrl(typeof rawSync.googleIcsUrl === 'string' ? rawSync.googleIcsUrl : undefined) ?? '',
      googleConnected: false,
      microsoftClientId: asTrimmedString(rawSync.microsoftClientId, 200, ''),
      microsoftTenantId: asTrimmedString(rawSync.microsoftTenantId, 100, 'common') || 'common',
      outlookIcsUrl: sanitizeHttpsUrl(typeof rawSync.outlookIcsUrl === 'string' ? rawSync.outlookIcsUrl : undefined) ?? '',
      microsoftConnected: false,
      portaalIcsUrl: sanitizeHttpsUrl(typeof rawSync.portaalIcsUrl === 'string' ? rawSync.portaalIcsUrl : undefined) ?? '',
    },
  };
}
