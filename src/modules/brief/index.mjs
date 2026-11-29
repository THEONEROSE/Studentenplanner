import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatISODate, safeJsonParse } from '../state/index.mjs';
import { detectClashes, findFreeWindows } from '../agenda/index.mjs';

const FENCE_RE = /<\/?untrusted_calendar_and_student_data>/gi;

export function buildSafeContext(state, now = new Date()) {
  const todayIso = formatISODate(now);
  const todayEvents = (state.events || []).filter((e) => e.date === todayIso);
  const openTasks = (state.tasks || []).filter((t) => !t.done);
  const courses = state.courses || [];
  const raw = [
    `Today: ${todayIso}`,
    `Courses (${courses.length}): ${courses.map((c) => `${c.code} ${c.name}`).join(', ') || 'none'}`,
    `Today events (${todayEvents.length}): ${todayEvents.map((e) => `${e.startTime}-${e.endTime} ${e.title}`).join(' | ') || 'none'}`,
    `Open tasks (${openTasks.length}): ${openTasks.slice(0, 10).map((t) => `[${t.priority}] ${t.title} (due ${t.dueDate})`).join(' | ') || 'none'}`,
  ].join('\n');
  // Neutralize boundary breakout tags from untrusted external calendar/course strings
  return raw.replace(FENCE_RE, '[redacted-tag]');
}

export function generateLocalBrief(state, prompt = '', now = new Date()) {
  const todayIso = formatISODate(now);
  const todayEvents = (state.events || []).filter((e) => e.date === todayIso);
  const openTasks = (state.tasks || []).filter((t) => !t.done);
  const { clashes } = detectClashes(state.events || []);
  const free = findFreeWindows(state.events || [], todayIso);
  const topTask = [...openTasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

  const lines = [
    `Daily Brief (${todayIso})`,
    `1. Schedule: ${todayEvents.length} event(s) today, ${clashes.length} clash(es) overall.`,
    free[0]
      ? `2. Best free window today: ${free[0].startTime}-${free[0].endTime} (${free[0].durationMinutes} min).`
      : '2. Best free window today: no 60+ min open slot.',
    topTask
      ? `3. Top open task: ${topTask.title} (due ${topTask.dueDate}, ${topTask.priority}).`
      : '3. Open tasks: none.',
    `4. Courses tracked: ${(state.courses || []).length}.`,
  ];
  if (prompt && prompt.trim()) {
    lines.push(`Prompt note: ${prompt.trim().slice(0, 120)}`);
  }
  return {
    text: lines.join('\n'),
    stats: {
      todayIso,
      todayEvents: todayEvents.length,
      openTasks: openTasks.length,
      clashes: clashes.length,
      freeWindows: free.length,
    },
  };
}

export function run(input) {
  try {
    if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid module input.' };
    const now = input.nowIso ? new Date(input.nowIso) : new Date();
    switch (input.action) {
      case 'summarize':
        return { ok: true, data: generateLocalBrief(input.state || {}, input.prompt || '', now) };
      case 'buildSafeContext':
        return { ok: true, data: { context: buildSafeContext(input.state || {}, now) } };
      default:
        return { ok: false, error: `Unknown brief action: ${String(input.action)}` };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  const payload = raw ? safeJsonParse(raw) : { action: 'summarize', state: {} };
  const result = run(payload);
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exit(result.ok ? 0 : 1);
}
