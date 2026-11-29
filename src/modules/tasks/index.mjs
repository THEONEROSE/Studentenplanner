import { createUuid, formatISODate, safeJsonParse } from '../state/index.mjs';
import { addEvent, findFreeWindows, minutesToTime, timeToMinutes } from '../agenda/index.mjs';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_PRIORITIES = new Set(['high', 'medium', 'low']);
const MAX_TASKS = 500;

export function normalizeTask(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Task payload must be an object.');
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 140) : '';
  const dueDate = typeof raw.dueDate === 'string' && ISO_DATE_RE.test(raw.dueDate) ? raw.dueDate : '';
  if (!title || !dueDate) throw new Error('Task requires non-empty title and YYYY-MM-DD dueDate.');
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : createUuid(),
    title,
    subtitle: typeof raw.subtitle === 'string' && raw.subtitle.trim() ? raw.subtitle.trim().slice(0, 200) : undefined,
    courseId: typeof raw.courseId === 'string' && raw.courseId.trim() ? raw.courseId.trim().slice(0, 80) : undefined,
    externalId: typeof raw.externalId === 'string' && raw.externalId.trim() ? raw.externalId.trim().slice(0, 200) : undefined,
    dueDate,
    priority: ALLOWED_PRIORITIES.has(raw.priority) ? raw.priority : 'medium',
    lockIn: Boolean(raw.lockIn),
    done: Boolean(raw.done),
    score: typeof raw.score === 'number' && Number.isFinite(raw.score) ? Math.min(100, Math.max(0, raw.score)) : 20,
  };
}

export function addTask(tasks, taskInput) {
  const list = Array.isArray(tasks) ? tasks : [];
  if (list.length >= MAX_TASKS) throw new Error(`Task limit reached (${MAX_TASKS}).`);
  const task = normalizeTask(taskInput);
  return { tasks: [task, ...list], added: task };
}

export function toggleTask(tasks, id) {
  const list = Array.isArray(tasks) ? tasks : [];
  let toggled = null;
  const next = list.map((t) => {
    if (t.id !== id) return t;
    toggled = { ...t, done: !t.done };
    return toggled;
  });
  if (!toggled) throw new Error(`Task not found: ${id}`);
  return { tasks: next, toggled };
}

export function removeTask(tasks, id) {
  const list = Array.isArray(tasks) ? tasks : [];
  const next = list.filter((t) => t.id !== id);
  return { tasks: next, removedCount: list.length - next.length };
}

export function getTaskStats(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const done = list.filter((t) => t.done).length;
  const open = list.length - done;
  const highPriorityOpen = list.filter((t) => !t.done && t.priority === 'high').length;
  return { total: list.length, open, done, highPriorityOpen };
}

export function scheduleTaskIntoNextFreeWindow(tasks, events, taskId, now = new Date()) {
  const taskList = Array.isArray(tasks) ? tasks : [];
  const eventList = Array.isArray(events) ? events : [];
  const task = taskList.find((t) => t.id === taskId);
  if (!task) throw new Error(`Task not found: ${taskId}`);

  const slotKey = `task-slot-${task.id}`;
  const existing = eventList.find((e) => e.externalId === slotKey);
  if (existing) return { events: eventList, scheduled: existing, alreadyScheduled: true };

  for (let offset = 0; offset <= 1; offset++) {
    const day = new Date(now);
    day.setDate(day.getDate() + offset);
    const dateIso = formatISODate(day);
    const windows = findFreeWindows(eventList, dateIso, 8 * 60 + 30, 20 * 60, 60);
    if (windows.length > 0) {
      const startMin = timeToMinutes(windows[0].startTime);
      const endTime = minutesToTime(Math.min(startMin + 60, timeToMinutes(windows[0].endTime)));
      const { events: nextEvents, added } = addEvent(eventList, {
        title: task.title,
        date: dateIso,
        startTime: windows[0].startTime,
        endTime,
        category: 'study',
        source: 'manual',
        courseId: task.courseId,
        externalId: slotKey,
        location: 'Planned from Tasks',
      });
      return { events: nextEvents, scheduled: added, alreadyScheduled: false };
    }
  }
  throw new Error('No 60-minute free window available today or tomorrow.');
}

export function mirrorDeadlinesToTasks(existingTasks, events) {
  const base = Array.isArray(existingTasks) ? [...existingTasks] : [];
  const seenExternalIds = new Set(base.map((t) => t.externalId).filter(Boolean));
  let addedCount = 0;
  for (const ev of Array.isArray(events) ? events : []) {
    if (base.length >= MAX_TASKS) break;
    if (ev.category !== 'deadline') continue;
    const extKey = ev.externalId ? `deadline-${ev.externalId}` : `deadline-${ev.date}-${ev.title}`;
    if (seenExternalIds.has(extKey)) continue;
    seenExternalIds.add(extKey);
    const task = normalizeTask({
      title: ev.title,
      subtitle: ev.location ? `Canvas · ${ev.location}` : 'Canvas deadline',
      courseId: ev.courseId,
      externalId: extKey,
      dueDate: ev.date,
      priority: 'high',
      lockIn: false,
      done: false,
      score: 30,
    });
    base.unshift(task);
    addedCount++;
  }
  return { tasks: base, addedCount };
}

export function run(input) {
  try {
    if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid module input.' };
    const tasks = Array.isArray(input.tasks) ? input.tasks : [];
    switch (input.action) {
      case 'list':
        return { ok: true, data: { tasks: input.onlyOpen ? tasks.filter((t) => !t.done) : tasks } };
      case 'add':
        return { ok: true, data: addTask(tasks, input.task) };
      case 'toggle':
        return { ok: true, data: toggleTask(tasks, input.id) };
      case 'remove':
        return { ok: true, data: removeTask(tasks, input.id) };
      case 'stats':
        return { ok: true, data: getTaskStats(tasks) };
      case 'schedule': {
        const now = input.nowIso ? new Date(input.nowIso) : new Date();
        return { ok: true, data: scheduleTaskIntoNextFreeWindow(tasks, input.events || [], input.id, now) };
      }
      case 'mirrorDeadlines':
        return { ok: true, data: mirrorDeadlinesToTasks(tasks, input.events || []) };
      default:
        return { ok: false, error: `Unknown tasks action: ${String(input.action)}` };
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
      const payload = raw ? safeJsonParse(raw) : { action: 'stats', tasks: [] };
      const result = run(payload);
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exit(result.ok ? 0 : 1);
    }
  })();
}
