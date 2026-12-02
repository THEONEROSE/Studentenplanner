import { createUuid, safeJsonParse, sanitizeHttpsUrl } from '../state/index.mjs';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ALLOWED_CATEGORIES = new Set(['class', 'study', 'deadline', 'personal', 'work']);
const ALLOWED_SOURCES = new Set(['manual', 'google', 'outlook', 'teams', 'portaal', 'canvas', 'mytimetable']);
const MAX_EVENTS = 500;

export function timeToMinutes(hhmm) {
  if (typeof hhmm !== 'string' || hhmm.length < 5) return 0;
  const h = (hhmm.charCodeAt(0) - 48) * 10 + (hhmm.charCodeAt(1) - 48);
  const m = (hhmm.charCodeAt(3) - 48) * 10 + (hhmm.charCodeAt(4) - 48);
  return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : 0;
}

export function minutesToTime(totalMinutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function normalizeEvent(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Event payload must be an object.');
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 120) : '';
  const date = typeof raw.date === 'string' && ISO_DATE_RE.test(raw.date) ? raw.date : '';
  const startTime = typeof raw.startTime === 'string' && HHMM_RE.test(raw.startTime) ? raw.startTime : '';
  if (!title || !date || !startTime) throw new Error('Event requires title, YYYY-MM-DD date, and HH:MM startTime.');
  let endTime = typeof raw.endTime === 'string' && HHMM_RE.test(raw.endTime) ? raw.endTime : '';
  if (!endTime || timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    endTime = minutesToTime(timeToMinutes(startTime) + 30);
  }
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : createUuid(),
    title,
    date,
    startTime,
    endTime,
    category: ALLOWED_CATEGORIES.has(raw.category) ? raw.category : 'personal',
    source: ALLOWED_SOURCES.has(raw.source) ? raw.source : 'manual',
    externalId: typeof raw.externalId === 'string' && raw.externalId.trim() ? raw.externalId.trim().slice(0, 200) : undefined,
    joinUrl: sanitizeHttpsUrl(raw.joinUrl),
    courseId: typeof raw.courseId === 'string' && raw.courseId.trim() ? raw.courseId.trim().slice(0, 80) : undefined,
    location: typeof raw.location === 'string' && raw.location.trim() ? raw.location.trim().slice(0, 100) : undefined,
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim().slice(0, 400) : undefined,
  };
}

export function addEvent(events, eventInput) {
  const list = Array.isArray(events) ? events : [];
  if (list.length >= MAX_EVENTS) throw new Error(`Event limit reached (${MAX_EVENTS}).`);
  const ev = normalizeEvent(eventInput);
  return { events: [...list, ev], added: ev };
}

export function removeEvent(events, id) {
  const list = Array.isArray(events) ? events : [];
  const next = list.filter((e) => e.id !== id);
  return { events: next, removedCount: list.length - next.length };
}

export function importEventsBatch(existingEvents, incomingEvents, replaceSource, courseIdRemap = {}) {
  const base = Array.isArray(existingEvents) ? existingEvents : [];
  const kept = replaceSource
    ? base.filter((ev) => (replaceSource === 'outlook' ? ev.source !== 'outlook' && ev.source !== 'teams' : ev.source !== replaceSource))
    : [...base];
  const existingKeys = new Set(kept.map((ev) => ev.externalId || `${ev.date}-${ev.startTime}-${ev.title}`));
  const added = [];
  for (const item of Array.isArray(incomingEvents) ? incomingEvents : []) {
    if (kept.length + added.length >= MAX_EVENTS) break;
    const remappedCourseId = item.courseId && courseIdRemap[item.courseId] ? courseIdRemap[item.courseId] : item.courseId;
    const ev = normalizeEvent({ ...item, courseId: remappedCourseId });
    const key = ev.externalId || `${ev.date}-${ev.startTime}-${ev.title}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    added.push(ev);
  }
  return { events: [...kept, ...added], addedCount: added.length };
}

export function detectClashes(events) {
  const list = Array.isArray(events) ? events : [];
  const clashingIds = new Set();
  const clashes = [];
  const byDate = new Map();
  for (let i = 0; i < list.length; i++) {
    const ev = list[i];
    let arr = byDate.get(ev.date);
    if (!arr) {
      arr = [];
      byDate.set(ev.date, arr);
    }
    arr.push({ ev, start: timeToMinutes(ev.startTime), end: timeToMinutes(ev.endTime) });
  }
  for (const [date, dayEvents] of byDate.entries()) {
    if (dayEvents.length < 2) continue;
    dayEvents.sort((a, b) => a.start - b.start);
    for (let i = 0; i < dayEvents.length; i++) {
      const a = dayEvents[i];
      for (let j = i + 1; j < dayEvents.length; j++) {
        const b = dayEvents[j];
        // Monotonic start times: once b.start >= a.end, no later event can overlap a
        if (b.start >= a.end) break;
        clashingIds.add(a.ev.id);
        clashingIds.add(b.ev.id);
        clashes.push({ date, eventA: a.ev, eventB: b.ev });
      }
    }
  }
  return { clashingIds: Array.from(clashingIds), clashes };
}

export function findFreeWindows(events, date, dayStart = 9 * 60, dayEnd = 20 * 60, minMinutes = 60) {
  const dayEvents = (Array.isArray(events) ? events : [])
    .filter((e) => e.date === date)
    .map((e) => ({ start: Math.max(dayStart, timeToMinutes(e.startTime)), end: Math.min(dayEnd, timeToMinutes(e.endTime)) }))
    .filter((e) => e.end > e.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const ev of dayEvents) {
    const prev = merged[merged.length - 1];
    if (prev && ev.start <= prev.end) prev.end = Math.max(prev.end, ev.end);
    else merged.push({ ...ev });
  }

  const windows = [];
  let cursor = dayStart;
  for (const block of merged) {
    if (block.start - cursor >= minMinutes) {
      windows.push({ date, startTime: minutesToTime(cursor), endTime: minutesToTime(block.start), durationMinutes: block.start - cursor });
    }
    cursor = Math.max(cursor, block.end);
  }
  if (dayEnd - cursor >= minMinutes) {
    windows.push({ date, startTime: minutesToTime(cursor), endTime: minutesToTime(dayEnd), durationMinutes: dayEnd - cursor });
  }
  return windows;
}

export function run(input) {
  try {
    if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid module input.' };
    const events = Array.isArray(input.events) ? input.events : [];
    switch (input.action) {
      case 'list': {
        const filtered = input.date ? events.filter((e) => e.date === input.date) : events;
        return { ok: true, data: { events: filtered } };
      }
      case 'add':
        return { ok: true, data: addEvent(events, input.event) };
      case 'remove':
        return { ok: true, data: removeEvent(events, input.id) };
      case 'clear':
        return { ok: true, data: { events: [], clearedCount: events.length } };
      case 'importBatch':
        return { ok: true, data: importEventsBatch(events, input.incoming, input.replaceSource, input.courseIdRemap) };
      case 'clashes':
        return { ok: true, data: detectClashes(events) };
      case 'freeWindows':
        return { ok: true, data: { windows: findFreeWindows(events, input.date, input.dayStart, input.dayEnd, input.minMinutes) } };
      default:
        return { ok: false, error: `Unknown agenda action: ${String(input.action)}` };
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
      const payload = raw ? safeJsonParse(raw) : { action: 'list', events: [] };
      const result = run(payload);
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exit(result.ok ? 0 : 1);
    }
  })();
}
