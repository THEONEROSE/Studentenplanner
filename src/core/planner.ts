// Pure agenda/task logic shared by the web app and the CLI. See INVARIANTS.md for the proofs.
import { LIMITS } from './state.ts';
import { addDays, isoDate, toMinutes, toTime } from './time.ts';
import type { AgendaEvent, EventSource, Imported, State, Task } from './types.ts';

export interface Clash { date: string; a: AgendaEvent; b: AgendaEvent }
export interface FreeWindow { date: string; startTime: string; endTime: string; minutes: number }

/** Every overlapping pair of same-day events, in O(n log n + k). */
export function detectClashes(events: readonly AgendaEvent[]): { ids: Set<string>; clashes: Clash[] } {
  const sorted = [...events].sort((x, y) => (x.date + x.startTime).localeCompare(y.date + y.startTime));
  const ids = new Set<string>();
  const clashes: Clash[] = [];
  sorted.forEach((a, i) => {
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      // Sorted by start: once b starts after a ends (or on another day), nothing later overlaps a.
      if (b?.date !== a.date || toMinutes(b.startTime) >= toMinutes(a.endTime)) break;
      ids.add(a.id).add(b.id);
      clashes.push({ date: a.date, a, b });
    }
  });
  return { ids, clashes };
}

/** Gaps of at least `minMinutes` between dayStart and dayEnd on `date`. */
export function freeWindows(
  events: readonly AgendaEvent[], date: string, dayStart = 8 * 60 + 30, dayEnd = 20 * 60, minMinutes = 60,
): FreeWindow[] {
  const busy = events
    .filter((e) => e.date === date)
    .map((e) => [Math.max(dayStart, toMinutes(e.startTime)), Math.min(dayEnd, toMinutes(e.endTime))] as const)
    .filter(([s, e]) => e > s)
    .sort((x, y) => x[0] - y[0]);
  const windows: FreeWindow[] = [];
  let cursor = dayStart;
  for (const [start, end] of [...busy, [dayEnd, dayEnd] as const]) {
    if (start - cursor >= minMinutes) {
      windows.push({ date, startTime: toTime(cursor), endTime: toTime(start), minutes: start - cursor });
    }
    cursor = Math.max(cursor, end);
  }
  return windows;
}

/** Free windows on `day`; for today they start at the next quarter hour, never in the past. */
export function freeFrom(events: readonly AgendaEvent[], day: Date, now: Date): FreeWindow[] {
  const date = isoDate(day);
  const nowStart = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15;
  return date === isoDate(now) ? freeWindows(events, date, Math.max(8 * 60 + 30, nowStart)) : freeWindows(events, date);
}

/** Book a 60-minute study block for a task in the first free window today or tomorrow. */
export function scheduleTask(events: readonly AgendaEvent[], task: Task, now = new Date()): AgendaEvent | null {
  const externalId = `task-slot-${task.id}`;
  const existing = events.find((e) => e.externalId === externalId);
  if (existing) return existing;
  for (const day of [now, addDays(now, 1)]) {
    const slot = freeFrom(events, day, now)[0];
    if (!slot) continue;
    return {
      id: crypto.randomUUID(), title: task.title, date: slot.date, startTime: slot.startTime,
      endTime: toTime(toMinutes(slot.startTime) + 60), category: 'study', source: 'manual',
      courseId: task.courseId, externalId, location: 'Planned from Tasks',
    };
  }
  return null;
}

/** Each Canvas deadline becomes one high-priority task; re-syncs never duplicate. */
export function mirrorDeadlines(tasks: readonly Task[], events: readonly AgendaEvent[]): Task[] {
  const seen = new Set(tasks.map((t) => t.externalId));
  const added: Task[] = events
    .filter((e) => e.category === 'deadline' && !seen.has(`deadline-${e.externalId ?? e.id}`))
    .map((e) => ({
      id: crypto.randomUUID(), title: e.title, subtitle: e.location ? `Canvas · ${e.location}` : 'Canvas deadline',
      courseId: e.courseId, externalId: `deadline-${e.externalId ?? e.id}`, dueDate: e.date,
      priority: 'high', lockIn: false, done: false,
    }));
  return [...added, ...tasks].slice(0, LIMITS.tasks);
}

const eventKey = (e: AgendaEvent): string => e.externalId ?? `${e.date}-${e.startTime}-${e.title}`;

/** Replace every event from `source` with a fresh import, merging courses by code. */
export function applyImport(state: State, source: EventSource, imported: Imported): State {
  const courses = [...state.courses];
  const remap = new Map<string, string>();
  for (const c of imported.courses) {
    const same = courses.find((x) => x.code.toLowerCase() === c.code.toLowerCase());
    if (same) remap.set(c.id, same.id);
    else if (courses.length < LIMITS.courses) courses.push(c);
  }
  const kept = state.events.filter((e) => e.source !== source);
  const seen = new Set(kept.map(eventKey));
  const fresh = imported.events.filter((e) => {
    const isNew = !seen.has(eventKey(e));
    seen.add(eventKey(e));
    return isNew;
  });
  const added = fresh.map((e) => ({ ...e, source, courseId: (e.courseId && remap.get(e.courseId)) ?? e.courseId }));
  const events = [...kept, ...added].slice(0, LIMITS.events);
  return { ...state, courses, events, tasks: source === 'canvas' ? mirrorDeadlines(state.tasks, events) : state.tasks };
}
