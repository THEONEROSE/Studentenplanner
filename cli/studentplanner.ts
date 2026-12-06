#!/usr/bin/env node
// StudentPlanner CLI: the same core as the web app, against a JSON store file. Run with Node 22.18+.
import fs from 'node:fs/promises';
import path from 'node:path';
import { localBrief } from '../src/core/brief.ts';
import { parseIcs } from '../src/core/ics.ts';
import { normalizeFeedUrl, UNIVERSITIES } from '../src/core/mytimetable.ts';
import { applyImport, detectClashes, freeWindows, scheduleTask } from '../src/core/planner.ts';
import { LIMITS, exportBackup, importBackup, parseCourse, parseEvent, parseTask, seedState } from '../src/core/state.ts';
import { isoDate } from '../src/core/time.ts';
import type { FeedKind, State } from '../src/core/types.ts';

type Flags = Record<string, string | true>;
type Command =
  | { kind: 'help' | 'init' | 'status' | 'brief' | 'course-list' | 'agenda-clear' | 'agenda-clashes' | 'universities' }
  | { kind: 'course-add' | 'agenda-add' | 'task-add'; fields: Flags }
  | { kind: 'course-remove' | 'agenda-remove' | 'task-toggle' | 'task-schedule' | 'task-remove'; id: string }
  | { kind: 'agenda-list'; date: string | undefined }
  | { kind: 'agenda-free'; date: string }
  | { kind: 'task-list'; open: boolean }
  | { kind: 'import'; source: FeedKind; file: string }
  | { kind: 'check-link'; link: string; uni: string | undefined }
  | { kind: 'backup-export' | 'backup-import'; file: string };
interface Outcome { text: string; data: unknown; state?: State }

const HELP = `Usage: studentplanner [--store <file>] [--json] [--now YYYY-MM-DD] <command>
  init | status | brief
  course list | add --code <c> --name <n> [--color <c>] [--credits <n>] | remove <id-or-code>
  agenda list [--date <d>] | add --title <t> --date <d> --start <HH:MM> [--end <HH:MM>] [--category <c>] | remove <id> | clear | clashes | free [--date <d>]
  task list [--open] | add --title <t> --due <d> [--priority high|medium|low] [--lock] | toggle <id> | schedule <id> | remove <id>
  import <mytimetable|canvas|portaal|google|outlook> <ics-file>
  mytimetable universities | check <link> [--uni <id>]
  backup export <file> | import <file>`;

const FEED_KINDS: readonly FeedKind[] = ['mytimetable', 'canvas', 'portaal', 'google', 'outlook'];
const fail = (msg: string): never => { throw new Error(msg); };
const need = (v: string | undefined, what: string): string => v ?? fail(`Missing ${what}.`);
const flag = (f: Flags, k: string): string | undefined => (typeof f[k] === 'string' ? f[k] : undefined);

function parseArgs(argv: readonly string[]): { pos: string[]; flags: Flags } {
  const pos: string[] = [];
  const flags: Flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i] ?? '';
    const next = argv[i + 1];
    if (!token.startsWith('--')) pos.push(token);
    else if (['--json', '--open', '--lock', '--help'].includes(token) || next === undefined || next.startsWith('--')) flags[token.slice(2)] = true;
    else {
      flags[token.slice(2)] = next;
      i++;
    }
  }
  return { pos, flags };
}

function parseCommand([cmd = 'help', sub = '', arg]: readonly string[], f: Flags): Command {
  if (f.help === true) return { kind: 'help' };
  switch (`${cmd} ${sub}`.trim()) {
    case 'help': return { kind: 'help' };
    case 'init': return { kind: 'init' };
    case 'status': return { kind: 'status' };
    case 'brief': return { kind: 'brief' };
    case 'course list': return { kind: 'course-list' };
    case 'course add': return { kind: 'course-add', fields: f };
    case 'course remove': return { kind: 'course-remove', id: need(arg, 'course id or code') };
    case 'agenda list': return { kind: 'agenda-list', date: flag(f, 'date') };
    case 'agenda add': return { kind: 'agenda-add', fields: f };
    case 'agenda remove': return { kind: 'agenda-remove', id: need(arg, 'event id') };
    case 'agenda clear': return { kind: 'agenda-clear' };
    case 'agenda clashes': return { kind: 'agenda-clashes' };
    case 'agenda free': return { kind: 'agenda-free', date: flag(f, 'date') ?? flag(f, 'now') ?? isoDate(new Date()) };
    case 'task list': return { kind: 'task-list', open: f.open === true };
    case 'task add': return { kind: 'task-add', fields: f };
    case 'task toggle': return { kind: 'task-toggle', id: need(arg, 'task id') };
    case 'task schedule': return { kind: 'task-schedule', id: need(arg, 'task id') };
    case 'task remove': return { kind: 'task-remove', id: need(arg, 'task id') };
    case 'mytimetable universities': return { kind: 'universities' };
    case 'mytimetable check': return { kind: 'check-link', link: need(arg, 'MyTimetable link'), uni: flag(f, 'uni') };
    case 'backup export': return { kind: 'backup-export', file: need(arg, 'backup file') };
    case 'backup import': return { kind: 'backup-import', file: need(arg, 'backup file') };
    default:
      if (cmd === 'import') {
        const source = FEED_KINDS.find((k) => k === sub) ?? fail(`Unknown import source: ${sub}. Use ${FEED_KINDS.join(', ')}.`);
        return { kind: 'import', source, file: need(arg, '.ics file') };
      }
      return fail(`Unknown command: ${[cmd, sub].join(' ').trim()}. Run "help".`);
  }
}

async function execute(c: Command, s: State, now: Date): Promise<Outcome> {
  const ok = (text: string, data: unknown, state?: State): Outcome => (state ? { text, data, state } : { text, data });
  switch (c.kind) {
    case 'help': return ok(HELP, { help: true });
    case 'init': return ok('Initialized a clean store.', {}, seedState());
    case 'status': {
      const open = s.tasks.filter((t) => !t.done).length;
      const data = { courses: s.courses.length, events: s.events.length, clashes: detectClashes(s.events).clashes.length, openTasks: open, doneTasks: s.tasks.length - open };
      return ok(`Courses: ${String(data.courses)} | Events: ${String(data.events)} (${String(data.clashes)} clashes) | Tasks: ${String(open)} open / ${String(data.doneTasks)} done`, data);
    }
    case 'brief': return ok(localBrief(s, now), { text: localBrief(s, now) });
    case 'course-list': return ok(s.courses.map((x) => `${x.code} - ${x.name} [${x.id}]`).join('\n') || 'No courses.', { courses: s.courses });
    case 'course-add': {
      const course = parseCourse({ code: c.fields.code, name: c.fields.name, color: c.fields.color, credits: Number(c.fields.credits) }) ?? fail('Course needs --code and --name.');
      if (s.courses.some((x) => x.code.toLowerCase() === course.code.toLowerCase())) fail(`Course ${course.code} already exists.`);
      if (s.courses.length >= LIMITS.courses) fail(`Course limit reached (${String(LIMITS.courses)}).`);
      return ok(`Added course ${course.code} (${course.id})`, { added: course }, { ...s, courses: [...s.courses, course] });
    }
    case 'course-remove': {
      const key = c.id.toLowerCase();
      const courses = s.courses.filter((x) => x.id.toLowerCase() !== key && x.code.toLowerCase() !== key);
      return ok(`Removed ${String(s.courses.length - courses.length)} course(s).`, { removed: s.courses.length - courses.length }, { ...s, courses });
    }
    case 'agenda-list': {
      const events = s.events.filter((e) => !c.date || e.date === c.date);
      return ok(events.map((e) => `${e.date} ${e.startTime}-${e.endTime} ${e.title} [${e.id}]`).join('\n') || 'No agenda events.', { events });
    }
    case 'agenda-add': {
      const f = c.fields;
      const event = parseEvent({ title: f.title, date: f.date, startTime: f.start, endTime: f.end, category: f.category, courseId: f.course, location: f.location })
        ?? fail('Event needs --title, --date YYYY-MM-DD and --start HH:MM.');
      if (s.events.length >= LIMITS.events) fail(`Event limit reached (${String(LIMITS.events)}).`);
      return ok(`Added event ${event.title} (${event.id})`, { added: event }, { ...s, events: [...s.events, event] });
    }
    case 'agenda-remove': {
      const events = s.events.filter((e) => e.id !== c.id);
      return ok(`Removed ${String(s.events.length - events.length)} event(s).`, { removed: s.events.length - events.length }, { ...s, events });
    }
    case 'agenda-clear': return ok(`Cleared ${String(s.events.length)} event(s).`, { removed: s.events.length }, { ...s, events: [] });
    case 'agenda-clashes': {
      const { clashes } = detectClashes(s.events);
      return ok(clashes.map((x) => `${x.date}: ${x.a.title} <-> ${x.b.title}`).join('\n') || 'No clashes.', { clashes });
    }
    case 'agenda-free': {
      const windows = freeWindows(s.events, c.date);
      return ok(windows.map((w) => `${w.date} ${w.startTime}-${w.endTime} (${String(w.minutes)} min)`).join('\n') || 'No free windows.', { windows });
    }
    case 'task-list': {
      const tasks = s.tasks.filter((t) => !c.open || !t.done);
      return ok(tasks.map((t) => `[${t.done ? 'x' : ' '}] (${t.priority}) ${t.title} due ${t.dueDate} [${t.id}]`).join('\n') || 'No tasks.', { tasks });
    }
    case 'task-add': {
      const f = c.fields;
      const task = parseTask({ title: f.title, dueDate: f.due, priority: f.priority, courseId: f.course, lockIn: f.lock === true }) ?? fail('Task needs --title and --due YYYY-MM-DD.');
      if (s.tasks.length >= LIMITS.tasks) fail(`Task limit reached (${String(LIMITS.tasks)}).`);
      return ok(`Added task ${task.title} (${task.id})`, { added: task }, { ...s, tasks: [task, ...s.tasks] });
    }
    case 'task-toggle': {
      const task = s.tasks.find((t) => t.id === c.id) ?? fail(`Task not found: ${c.id}`);
      const toggled = { ...task, done: !task.done };
      return ok(`Task ${task.id} done=${String(toggled.done)}`, { toggled }, { ...s, tasks: s.tasks.map((t) => (t.id === c.id ? toggled : t)) });
    }
    case 'task-schedule': {
      const task = s.tasks.find((t) => t.id === c.id) ?? fail(`Task not found: ${c.id}`);
      const slot = scheduleTask(s.events, task, now) ?? fail('No 60-minute free window today or tomorrow.');
      const events = s.events.some((e) => e.id === slot.id) ? s.events : [...s.events, slot];
      return ok(`Scheduled "${slot.title}" on ${slot.date} ${slot.startTime}-${slot.endTime}`, { scheduled: slot }, { ...s, events });
    }
    case 'task-remove': {
      const tasks = s.tasks.filter((t) => t.id !== c.id);
      return ok(`Removed ${String(s.tasks.length - tasks.length)} task(s).`, { removed: s.tasks.length - tasks.length }, { ...s, tasks });
    }
    case 'import': {
      const imported = parseIcs(await fs.readFile(c.file, 'utf8'), c.source, now);
      const next = applyImport(s, c.source, imported);
      const data = { events: imported.events.length, courses: next.courses.length - s.courses.length, tasks: next.tasks.length - s.tasks.length, skipped: imported.skipped };
      return ok(`Imported ${String(data.events)} ${c.source} event(s), ${String(data.courses)} new course(s), ${String(data.tasks)} new task(s); ${String(data.skipped)} outside the window skipped.`, data, next);
    }
    case 'universities': return ok(UNIVERSITIES.map((u) => `${u.id.padEnd(8)} ${u.name}  (https://${u.host})`).join('\n'), { universities: UNIVERSITIES });
    case 'check-link': {
      const r = normalizeFeedUrl(c.link, c.uni);
      return r.ok ? ok(`OK: ${r.value.university.name}\nFeed URL: ${r.value.url}`, r.value) : fail(r.error);
    }
    case 'backup-export':
      await fs.writeFile(c.file, exportBackup(s, now), 'utf8');
      return ok(`Exported backup to ${path.resolve(c.file)}`, { path: path.resolve(c.file) });
    case 'backup-import': {
      const r = importBackup(await fs.readFile(c.file, 'utf8'));
      if (!r.ok) return fail(r.error);
      const data = { courses: r.value.courses.length, events: r.value.events.length, tasks: r.value.tasks.length };
      return ok(`Imported backup (${String(data.courses)} courses, ${String(data.events)} events, ${String(data.tasks)} tasks).`, data, r.value);
    }
  }
}

async function loadStore(file: string): Promise<State> {
  const text = await fs.readFile(file, 'utf8').catch((err: unknown) => {
    if (err instanceof Error && 'code' in err && err.code === 'ENOENT') return null;
    throw err;
  });
  if (text === null) return seedState();
  const r = importBackup(text);
  return r.ok ? r.value : fail(`Store ${file}: ${r.error}`);
}

/** Run one command; returns what to print. Exported for tests. */
export async function runCli(argv: readonly string[]): Promise<{ output: string; data: unknown }> {
  const { pos, flags } = parseArgs(argv);
  const store = path.resolve(flag(flags, 'store') ?? '.studentplanner-cli.json');
  const nowFlag = flag(flags, 'now');
  const now = nowFlag ? new Date(`${nowFlag}T12:00:00`) : new Date();
  if (Number.isNaN(now.getTime())) fail('--now must be YYYY-MM-DD.');
  const command = parseCommand(pos, flags);
  const result = await execute(command, command.kind === 'init' ? seedState() : await loadStore(store), now);
  if (result.state) {
    await fs.mkdir(path.dirname(store), { recursive: true });
    await fs.writeFile(store, exportBackup(result.state, now), 'utf8');
  }
  return { output: flags.json === true ? JSON.stringify(result.data) : result.text, data: result.data };
}

if (path.resolve(process.argv[1] ?? '') === import.meta.filename) {
  runCli(process.argv.slice(2)).then(
    (r) => { process.stdout.write(`${r.output}\n`); },
    (err: unknown) => { process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`); process.exitCode = 1; },
  );
}
