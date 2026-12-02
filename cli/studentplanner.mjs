#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as stateMod from '../src/modules/state/index.mjs';
import * as coursesMod from '../src/modules/courses/index.mjs';
import * as agendaMod from '../src/modules/agenda/index.mjs';
import * as tasksMod from '../src/modules/tasks/index.mjs';
import * as canvasMod from '../src/modules/canvas/index.mjs';
import * as mytimetableMod from '../src/modules/mytimetable/index.mjs';
import * as briefMod from '../src/modules/brief/index.mjs';

const BOOLEAN_FLAGS = new Set(['json', 'help', 'open']);

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (BOOLEAN_FLAGS.has(key) || !next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}

function unwrap(res) {
  if (!res || !res.ok) throw new Error(res?.error || 'Module execution failed.');
  return res.data;
}

export async function runCli(argv = process.argv.slice(2)) {
  const { positionals, flags } = parseArgs(argv);
  const storePath = path.resolve(typeof flags.store === 'string' ? flags.store : '.studentplanner-cli.json');
  const asJson = Boolean(flags.json);
  const [cmd, sub, ...rest] = positionals;

  if (!cmd || cmd === 'help' || flags.help) {
    const helpText = [
      'StudentPlanner CLI',
      'Usage: node cli/studentplanner.mjs [--store <path>] [--json] <command>',
      'Commands:',
      '  init',
      '  status',
      '  course list | add --code <c> --name <n> [--room <r>] [--color <c>] | remove <idOrCode>',
      '  agenda list [--date YYYY-MM-DD] | add --title <t> --date <d> --start <HH:MM> [--end <HH:MM>] [--category <c>] | remove <id> | clear | clashes | free --date <d>',
      '  task list [--open] | add --title <t> --due <YYYY-MM-DD> [--priority high|medium|low] | toggle <id> | schedule <id> [--now YYYY-MM-DD] | remove <id>',
      '  canvas import <ics-file> [--now YYYY-MM-DD]',
      '  mytimetable universities | check <link> [--uni <id>] | import <ics-file> [--now YYYY-MM-DD]',
      '  brief [prompt] [--now YYYY-MM-DD]',
      '  backup export <file> | import <file>',
    ].join('\n');
    return { ok: true, output: helpText, data: { help: true } };
  }

  if (cmd === 'init') {
    const seed = unwrap(await stateMod.run({ action: 'seed' }));
    const saved = unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state: seed }));
    return { ok: true, data: saved, output: `Initialized clean store at ${saved.path}` };
  }

  let state = unwrap(await stateMod.run({ action: 'loadFile', filePath: storePath }));

  if (cmd === 'status') {
    const clashes = unwrap(agendaMod.run({ action: 'clashes', events: state.events }));
    const taskStats = unwrap(tasksMod.run({ action: 'stats', tasks: state.tasks }));
    const data = {
      storePath,
      courses: state.courses.length,
      events: state.events.length,
      clashes: clashes.clashes.length,
      tasks: taskStats,
    };
    const output = `Courses: ${data.courses} | Events: ${data.events} (${data.clashes} clashes) | Tasks: ${taskStats.open} open / ${taskStats.done} done`;
    return { ok: true, data, output: asJson ? JSON.stringify(data) : output };
  }

  if (cmd === 'course') {
    if (sub === 'list') {
      const data = unwrap(coursesMod.run({ action: 'list', courses: state.courses }));
      const output = data.courses.length
        ? data.courses.map((c) => `${c.code} - ${c.name} [${c.id}]`).join('\n')
        : 'No courses.';
      return { ok: true, data, output: asJson ? JSON.stringify(data) : output };
    }
    if (sub === 'add') {
      const data = unwrap(
        coursesMod.run({
          action: 'add',
          courses: state.courses,
          course: { code: flags.code, name: flags.name, room: flags.room, color: flags.color },
        })
      );
      state = { ...state, courses: data.courses };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Added course ${data.added.code} (${data.added.id})` };
    }
    if (sub === 'remove') {
      const data = unwrap(coursesMod.run({ action: 'remove', courses: state.courses, idOrCode: rest[0] }));
      state = { ...state, courses: data.courses };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Removed ${data.removedCount} course(s).` };
    }
    throw new Error(`Unknown course subcommand: ${String(sub)}`);
  }

  if (cmd === 'agenda') {
    if (sub === 'list') {
      const data = unwrap(agendaMod.run({ action: 'list', events: state.events, date: typeof flags.date === 'string' ? flags.date : undefined }));
      const output = data.events.length
        ? data.events.map((e) => `${e.date} ${e.startTime}-${e.endTime} ${e.title} [${e.id}]`).join('\n')
        : 'No agenda events.';
      return { ok: true, data, output: asJson ? JSON.stringify(data) : output };
    }
    if (sub === 'add') {
      const data = unwrap(
        agendaMod.run({
          action: 'add',
          events: state.events,
          event: {
            title: flags.title,
            date: flags.date,
            startTime: flags.start,
            endTime: flags.end,
            category: flags.category,
            courseId: flags.course,
            location: flags.location,
          },
        })
      );
      state = { ...state, events: data.events };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Added event ${data.added.title} (${data.added.id})` };
    }
    if (sub === 'remove') {
      const data = unwrap(agendaMod.run({ action: 'remove', events: state.events, id: rest[0] }));
      state = { ...state, events: data.events };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Removed ${data.removedCount} event(s).` };
    }
    if (sub === 'clear') {
      const data = unwrap(agendaMod.run({ action: 'clear', events: state.events }));
      state = { ...state, events: data.events };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Cleared ${data.clearedCount} event(s).` };
    }
    if (sub === 'clashes') {
      const data = unwrap(agendaMod.run({ action: 'clashes', events: state.events }));
      const output = data.clashes.length
        ? data.clashes.map((c) => `${c.date}: ${c.eventA.title} <-> ${c.eventB.title}`).join('\n')
        : 'No clashes.';
      return { ok: true, data, output: asJson ? JSON.stringify(data) : output };
    }
    if (sub === 'free') {
      const date = typeof flags.date === 'string' ? flags.date : stateMod.formatISODate();
      const data = unwrap(agendaMod.run({ action: 'freeWindows', events: state.events, date }));
      const output = data.windows.length
        ? data.windows.map((w) => `${w.date} ${w.startTime}-${w.endTime} (${w.durationMinutes} min)`).join('\n')
        : 'No free windows.';
      return { ok: true, data, output: asJson ? JSON.stringify(data) : output };
    }
    throw new Error(`Unknown agenda subcommand: ${String(sub)}`);
  }

  if (cmd === 'task') {
    if (sub === 'list') {
      const data = unwrap(tasksMod.run({ action: 'list', tasks: state.tasks, onlyOpen: Boolean(flags.open) }));
      const output = data.tasks.length
        ? data.tasks.map((t) => `[${t.done ? 'x' : ' '}] (${t.priority}) ${t.title} due ${t.dueDate} [${t.id}]`).join('\n')
        : 'No tasks.';
      return { ok: true, data, output: asJson ? JSON.stringify(data) : output };
    }
    if (sub === 'add') {
      const data = unwrap(
        tasksMod.run({
          action: 'add',
          tasks: state.tasks,
          task: { title: flags.title, dueDate: flags.due, priority: flags.priority, courseId: flags.course },
        })
      );
      state = { ...state, tasks: data.tasks };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Added task ${data.added.title} (${data.added.id})` };
    }
    if (sub === 'toggle') {
      const data = unwrap(tasksMod.run({ action: 'toggle', tasks: state.tasks, id: rest[0] }));
      state = { ...state, tasks: data.tasks };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Toggled task ${data.toggled.id} -> done=${data.toggled.done}` };
    }
    if (sub === 'schedule') {
      const data = unwrap(
        tasksMod.run({
          action: 'schedule',
          tasks: state.tasks,
          events: state.events,
          id: rest[0],
          nowIso: typeof flags.now === 'string' ? flags.now : undefined,
        })
      );
      state = { ...state, events: data.events };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return {
        ok: true,
        data,
        output: asJson
          ? JSON.stringify(data)
          : `Scheduled "${data.scheduled.title}" on ${data.scheduled.date} ${data.scheduled.startTime}-${data.scheduled.endTime}`,
      };
    }
    if (sub === 'remove') {
      const data = unwrap(tasksMod.run({ action: 'remove', tasks: state.tasks, id: rest[0] }));
      state = { ...state, tasks: data.tasks };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Removed ${data.removedCount} task(s).` };
    }
    throw new Error(`Unknown task subcommand: ${String(sub)}`);
  }

  if (cmd === 'canvas' && sub === 'import') {
    const icsFile = rest[0];
    if (!icsFile) throw new Error('Provide an .ics file path.');
    const icsText = await fs.readFile(path.resolve(icsFile), 'utf8');
    const parsed = unwrap(canvasMod.run({ action: 'parseIcs', icsText, nowIso: typeof flags.now === 'string' ? flags.now : undefined }));
    const courseRes = unwrap(coursesMod.run({ action: 'importBatch', courses: state.courses, incoming: parsed.courses }));
    const eventRes = unwrap(
      agendaMod.run({
        action: 'importBatch',
        events: state.events,
        incoming: parsed.events,
        replaceSource: 'canvas',
        courseIdRemap: courseRes.idRemap,
      })
    );
    const taskMirror = unwrap(tasksMod.run({ action: 'mirrorDeadlines', tasks: state.tasks, events: eventRes.events }));
    state = { ...state, courses: courseRes.courses, events: eventRes.events, tasks: taskMirror.tasks };
    unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
    const data = {
      addedCourses: courseRes.addedCount,
      syncedEvents: eventRes.addedCount,
      addedTasks: taskMirror.addedCount,
      idRemap: courseRes.idRemap,
    };
    return {
      ok: true,
      data,
      output: asJson
        ? JSON.stringify(data)
        : `Synced ${data.syncedEvents} Canvas event(s), added ${data.addedCourses} new course(s), and mirrored ${data.addedTasks} deadline task(s).`,
    };
  }

  if (cmd === 'mytimetable') {
    if (sub === 'universities') {
      const data = unwrap(mytimetableMod.run({ action: 'universities' }));
      return {
        ok: true,
        data,
        output: asJson
          ? JSON.stringify(data)
          : data.universities.map((u) => `${u.id.padEnd(8)} ${u.name}  (https://${u.host})`).join('\n'),
      };
    }
    if (sub === 'check') {
      const data = unwrap(
        mytimetableMod.run({
          action: 'normalizeUrl',
          url: rest[0],
          universityId: typeof flags.uni === 'string' ? flags.uni : undefined,
        })
      );
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `OK: ${data.university.name}\nFeed URL: ${data.url}` };
    }
    if (sub === 'import') {
      const icsFile = rest[0];
      if (!icsFile) throw new Error('Provide an .ics file path.');
      const icsText = await fs.readFile(path.resolve(icsFile), 'utf8');
      const parsed = unwrap(
        mytimetableMod.run({ action: 'parseIcs', icsText, nowIso: typeof flags.now === 'string' ? flags.now : undefined })
      );
      const eventRes = unwrap(
        agendaMod.run({ action: 'importBatch', events: state.events, incoming: parsed.events, replaceSource: 'mytimetable' })
      );
      state = { ...state, events: eventRes.events };
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state }));
      const data = { syncedEvents: eventRes.addedCount, skippedOutsideWindow: parsed.skippedOutsideWindow, window: parsed.window };
      return {
        ok: true,
        data,
        output: asJson
          ? JSON.stringify(data)
          : `Synced ${data.syncedEvents} MyTimetable event(s) between ${data.window.from} and ${data.window.to}` +
            (data.skippedOutsideWindow ? ` (${data.skippedOutsideWindow} outside that window skipped).` : '.'),
      };
    }
    throw new Error(`Unknown mytimetable subcommand: ${String(sub)}`);
  }

  if (cmd === 'brief') {
    const prompt = [sub, ...rest].filter(Boolean).join(' ');
    const data = unwrap(briefMod.run({ action: 'summarize', state, prompt, nowIso: typeof flags.now === 'string' ? flags.now : undefined }));
    return { ok: true, data, output: asJson ? JSON.stringify(data) : data.text };
  }

  if (cmd === 'backup') {
    const targetFile = rest[0];
    if (!targetFile) throw new Error('Provide a backup file path.');
    const resolved = path.resolve(targetFile);
    if (sub === 'export') {
      const { json } = unwrap(await stateMod.run({ action: 'exportBackup', state }));
      await fs.writeFile(resolved, json, 'utf8');
      return { ok: true, data: { path: resolved }, output: asJson ? JSON.stringify({ path: resolved }) : `Exported backup to ${resolved}` };
    }
    if (sub === 'import') {
      const rawJson = await fs.readFile(resolved, 'utf8');
      const restored = unwrap(await stateMod.run({ action: 'importBackup', rawJson }));
      unwrap(await stateMod.run({ action: 'saveFile', filePath: storePath, state: restored }));
      const data = { courses: restored.courses.length, events: restored.events.length, tasks: restored.tasks.length };
      return { ok: true, data, output: asJson ? JSON.stringify(data) : `Imported backup (${data.courses} courses, ${data.events} events, ${data.tasks} tasks).` };
    }
    throw new Error(`Unknown backup subcommand: ${String(sub)}`);
  }

  throw new Error(`Unknown command: ${cmd}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const res = await runCli(process.argv.slice(2));
    process.stdout.write(`${res.output}\n`);
    process.exit(0);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
