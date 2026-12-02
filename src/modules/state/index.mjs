export const CURRENT_SCHEMA_VERSION = 1;
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ALLOWED_LOOKS = new Set(['natural', 'noir', 'notebook', 'editorial', 'japandi', 'riviera', 'seventies', 'arcade']);
const ALLOWED_COLORS = new Set(['indigo', 'violet', 'emerald', 'amber', 'rose', 'sky']);
const ALLOWED_SOURCES = new Set(['manual', 'google', 'outlook', 'teams', 'portaal', 'canvas', 'mytimetable']);
const ALLOWED_CATEGORIES = new Set(['class', 'study', 'deadline', 'personal', 'work']);
const ALLOWED_PRIORITIES = new Set(['high', 'medium', 'low']);

export function createUuid() {
  return globalThis.crypto.randomUUID();
}

export function formatISODate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSeedState() {
  return {
    userName: 'Student',
    semesterLabel: 'Schooljaar 2026–2027',
    look: 'natural',
    darkMode: false,
    quoteIndex: 0,
    studyStreakDays: 0,
    focusMinutesToday: 0,
    courses: [],
    events: [],
    tasks: [],
    exams: [],
    notes: [],
    aiSettings: {
      selectedModelOptionId: 'local-brief',
      customModelId: '',
      ollamaUrl: 'http://localhost:11434',
      apiKeys: {},
    },
    aiMessages: [],
    syncSettings: {
      googleClientId: '',
      googleCalendarId: 'primary',
      googleIcsUrl: '',
      googleConnected: false,
      microsoftClientId: '',
      microsoftTenantId: 'common',
      outlookIcsUrl: '',
      microsoftConnected: false,
      portaalIcsUrl: '',
      canvasIcsUrl: '',
      mytimetableUniversity: '',
      mytimetableIcsUrl: '',
    },
  };
}

function trimStr(val, maxLen, fallback = '') {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : fallback;
}

function clampNum(val, min, max, fallback) {
  return typeof val === 'number' && Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;
}

export function sanitizeHttpsUrl(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function safeJsonParse(raw) {
  return JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
    return value;
  });
}

export function validateState(candidate, fallback = createSeedState(), sessionApiKeys = {}) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return fallback;
  }
  const courses = [];
  if (Array.isArray(candidate.courses)) {
    for (const item of candidate.courses.slice(0, 50)) {
      if (!item || typeof item !== 'object') continue;
      const code = trimStr(item.code, 20);
      const name = trimStr(item.name, 100);
      if (!code || !name) continue;
      courses.push({
        id: trimStr(item.id, 80) || createUuid(),
        code,
        name,
        instructor: trimStr(item.instructor, 80, 'TBA'),
        room: trimStr(item.room, 60, 'TBA'),
        schedule: trimStr(item.schedule, 80, 'Flexible'),
        color: ALLOWED_COLORS.has(item.color) ? item.color : 'indigo',
        credits: clampNum(item.credits, 1, 20, 3),
        currentGrade: clampNum(item.currentGrade, 0, 100, 85),
        targetGrade: clampNum(item.targetGrade, 0, 100, 90),
        completedTopics: clampNum(item.completedTopics, 0, 200, 0),
        totalTopics: clampNum(item.totalTopics, 1, 200, 10),
      });
    }
  }
  const events = [];
  if (Array.isArray(candidate.events)) {
    for (const item of candidate.events.slice(0, 500)) {
      if (!item || typeof item !== 'object') continue;
      const title = trimStr(item.title, 120);
      const date = typeof item.date === 'string' && ISO_DATE_RE.test(item.date) ? item.date : '';
      const startTime = typeof item.startTime === 'string' && HHMM_RE.test(item.startTime) ? item.startTime : '';
      const endTime = typeof item.endTime === 'string' && HHMM_RE.test(item.endTime) ? item.endTime : startTime;
      if (!title || !date || !startTime) continue;
      events.push({
        id: trimStr(item.id, 80) || createUuid(),
        title,
        date,
        startTime,
        endTime,
        category: ALLOWED_CATEGORIES.has(item.category) ? item.category : 'personal',
        source: ALLOWED_SOURCES.has(item.source) ? item.source : undefined,
        externalId: trimStr(item.externalId, 200) || undefined,
        joinUrl: sanitizeHttpsUrl(item.joinUrl),
        courseId: trimStr(item.courseId, 80) || undefined,
        location: trimStr(item.location, 100) || undefined,
        notes: trimStr(item.notes, 400) || undefined,
      });
    }
  }
  const tasks = [];
  if (Array.isArray(candidate.tasks)) {
    for (const item of candidate.tasks.slice(0, 500)) {
      if (!item || typeof item !== 'object') continue;
      const title = trimStr(item.title, 140);
      const dueDate = typeof item.dueDate === 'string' && ISO_DATE_RE.test(item.dueDate) ? item.dueDate : '';
      if (!title || !dueDate) continue;
      tasks.push({
        id: trimStr(item.id, 80) || createUuid(),
        title,
        subtitle: trimStr(item.subtitle, 200) || undefined,
        courseId: trimStr(item.courseId, 80) || undefined,
        externalId: trimStr(item.externalId, 200) || undefined,
        dueDate,
        priority: ALLOWED_PRIORITIES.has(item.priority) ? item.priority : 'medium',
        lockIn: Boolean(item.lockIn),
        done: Boolean(item.done),
        score: clampNum(item.score, 0, 100, 20),
      });
    }
  }
  const cleanKeys =
    sessionApiKeys && typeof sessionApiKeys === 'object' && !Array.isArray(sessionApiKeys)
      ? Object.fromEntries(Object.entries(sessionApiKeys).filter((e) => typeof e[1] === 'string'))
      : {};

  return {
    ...fallback,
    userName: trimStr(candidate.userName, 60, fallback.userName) || fallback.userName,
    semesterLabel: trimStr(candidate.semesterLabel, 80, fallback.semesterLabel),
    look: ALLOWED_LOOKS.has(candidate.look) ? candidate.look : fallback.look,
    darkMode: typeof candidate.darkMode === 'boolean' ? candidate.darkMode : fallback.darkMode,
    quoteIndex: clampNum(candidate.quoteIndex, 0, 1000, 0),
    studyStreakDays: clampNum(candidate.studyStreakDays, 0, 3650, 0),
    focusMinutesToday: clampNum(candidate.focusMinutesToday, 0, 1440, 0),
    courses,
    events,
    tasks,
    exams: Array.isArray(candidate.exams) ? candidate.exams.slice(0, 100) : [],
    notes: Array.isArray(candidate.notes) ? candidate.notes.slice(0, 200) : [],
    aiSettings: {
      ...fallback.aiSettings,
      apiKeys: cleanKeys,
    },
    aiMessages: Array.isArray(candidate.aiMessages) ? candidate.aiMessages.slice(-100) : [],
    syncSettings: {
      ...fallback.syncSettings,
      ...(candidate.syncSettings && typeof candidate.syncSettings === 'object' ? {
        canvasIcsUrl: sanitizeHttpsUrl(candidate.syncSettings.canvasIcsUrl) ?? '',
        canvasLastSync: trimStr(candidate.syncSettings.canvasLastSync, 20) || undefined,
        mytimetableUniversity: trimStr(candidate.syncSettings.mytimetableUniversity, 20),
        mytimetableIcsUrl: sanitizeHttpsUrl(candidate.syncSettings.mytimetableIcsUrl) ?? '',
        mytimetableLastSync: trimStr(candidate.syncSettings.mytimetableLastSync, 20) || undefined,
      } : {}),
    },
  };
}

export function exportBackup(state) {
  const safe = validateState(state, createSeedState(), {});
  return JSON.stringify(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: safe,
    },
    null,
    2
  );
}

export function importBackup(rawJson) {
  if (typeof rawJson !== 'string' || rawJson.length > MAX_BACKUP_BYTES) {
    throw new Error('Backup exceeds 2 MB limit.');
  }
  const parsed = safeJsonParse(rawJson);
  if (parsed && typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(`Unsupported backup schemaVersion (${parsed.schemaVersion}).`);
  }
  const candidate = parsed?.data ?? parsed;
  if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.courses) || !Array.isArray(candidate.tasks) || !Array.isArray(candidate.events)) {
    throw new Error('Invalid backup: missing courses, tasks, or events.');
  }
  return validateState(candidate, createSeedState(), {});
}

export async function loadStateFile(filePath) {
  const [{ default: fs }, { default: path }] = await Promise.all([
    import(/* @vite-ignore */ 'node:fs/promises'),
    import(/* @vite-ignore */ 'node:path'),
  ]);
  const resolved = path.resolve(filePath);
  try {
    const raw = await fs.readFile(resolved, 'utf8');
    return importBackup(raw);
  } catch (err) {
    if (err && err.code === 'ENOENT') return createSeedState();
    throw err;
  }
}

export async function saveStateFile(filePath, state) {
  const [{ default: fs }, { default: path }] = await Promise.all([
    import(/* @vite-ignore */ 'node:fs/promises'),
    import(/* @vite-ignore */ 'node:path'),
  ]);
  const resolved = path.resolve(filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, exportBackup(state), 'utf8');
  return resolved;
}

export async function run(input) {
  try {
    if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid module input.' };
    switch (input.action) {
      case 'seed':
        return { ok: true, data: createSeedState() };
      case 'validate':
        return { ok: true, data: validateState(input.candidate, createSeedState(), input.sessionApiKeys) };
      case 'exportBackup':
        return { ok: true, data: { json: exportBackup(input.state) } };
      case 'importBackup':
        return { ok: true, data: importBackup(input.rawJson) };
      case 'loadFile':
        return { ok: true, data: await loadStateFile(input.filePath) };
      case 'saveFile':
        return { ok: true, data: { path: await saveStateFile(input.filePath, input.state) } };
      default:
        return { ok: false, error: `Unknown state action: ${String(input.action)}` };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

if (typeof process !== 'undefined' && process.argv?.[1]) {
  (async () => {
    const [{ default: path }, { fileURLToPath }] = await Promise.all([
      import(/* @vite-ignore */ 'node:path'),
      import(/* @vite-ignore */ 'node:url'),
    ]);
    if (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
      const chunks = [];
      for await (const c of process.stdin) chunks.push(c);
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      const payload = raw ? safeJsonParse(raw) : { action: 'seed' };
      const result = await run(payload);
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exit(result.ok ? 0 : 1);
    }
  })();
}
