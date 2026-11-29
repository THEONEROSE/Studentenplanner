import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function cli(args) {
  return execFileSync(process.execPath, ['cli/studentplanner.mjs', ...args], { encoding: 'utf8' }).trim();
}

test('CLI end-to-end paces: init, course, agenda, task, canvas import, brief, backup', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sp-cli-'));
  const store = path.join(dir, 'store.json');
  const icsPath = path.join(dir, 'canvas.ics');
  const backupPath = path.join(dir, 'backup.json');

  try {
    assert.match(cli(['--store', store, 'init']), /Initialized clean store/);

    const addCourse = JSON.parse(
      cli(['--store', store, '--json', 'course', 'add', '--code', 'ICT-204', '--name', 'Software Engineering'])
    );
    const manualCourseId = addCourse.added.id;

    cli(['--store', store, 'agenda', 'add', '--title', 'Standup', '--date', '2026-11-30', '--start', '10:00', '--end', '11:00']);
    cli(['--store', store, 'agenda', 'add', '--title', 'Lab', '--date', '2026-11-30', '--start', '10:30', '--end', '11:30']);
    const clashes = JSON.parse(cli(['--store', store, '--json', 'agenda', 'clashes']));
    assert.equal(clashes.clashes.length, 1);

    const addedTask = JSON.parse(
      cli(['--store', store, '--json', 'task', 'add', '--title', 'Write tests', '--due', '2026-12-01', '--priority', 'high'])
    );
    const scheduled = JSON.parse(
      cli(['--store', store, '--json', 'task', 'schedule', addedTask.added.id, '--now', '2026-11-30'])
    );
    assert.equal(scheduled.scheduled.date, '2026-11-30');
    assert.equal(scheduled.scheduled.startTime, '08:30');
    assert.equal(scheduled.scheduled.endTime, '09:30');
    cli(['--store', store, 'task', 'toggle', addedTask.added.id]);

    await fs.writeFile(
      icsPath,
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'UID:canvas-1',
        'DTSTART:20261201T140000',
        'DTEND:20261201T150000',
        'SUMMARY:Assignment 1 [ICT-204: Software Engineering]',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
      'utf8'
    );
    const canvasOut = JSON.parse(cli(['--store', store, '--json', 'canvas', 'import', icsPath, '--now', '2026-11-29']));
    assert.equal(canvasOut.addedCourses, 0);
    assert.equal(canvasOut.syncedEvents, 1);
    assert.equal(Object.values(canvasOut.idRemap)[0], manualCourseId);

    const brief = JSON.parse(cli(['--store', store, '--json', 'brief', '--now', '2026-11-30']));
    assert.equal(brief.stats.todayEvents, 3);
    assert.equal(brief.stats.clashes, 1);

    cli(['--store', store, 'backup', 'export', backupPath]);
    cli(['--store', store, 'init']);
    const imported = JSON.parse(cli(['--store', store, '--json', 'backup', 'import', backupPath]));
    assert.equal(imported.courses, 1);
    assert.equal(imported.events, 4);
    assert.equal(imported.tasks, 1);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
