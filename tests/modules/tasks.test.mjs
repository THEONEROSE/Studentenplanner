import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { run } from '../../src/modules/tasks/index.mjs';

test('tasks module: add, toggle, stats, and remove', () => {
  const added = run({
    action: 'add',
    tasks: [],
    task: { title: 'Finish Lab 3', dueDate: '2026-12-02', priority: 'high' },
  });
  assert.equal(added.ok, true);
  const id = added.data.added.id;

  const toggled = run({ action: 'toggle', tasks: added.data.tasks, id });
  assert.equal(toggled.ok, true);
  assert.equal(toggled.data.toggled.done, true);

  const stats = run({ action: 'stats', tasks: toggled.data.tasks });
  assert.equal(stats.ok, true);
  assert.equal(stats.data.done, 1);
  assert.equal(stats.data.open, 0);

  const removed = run({ action: 'remove', tasks: toggled.data.tasks, id });
  assert.equal(removed.ok, true);
  assert.equal(removed.data.removedCount, 1);

  const sched = run({
    action: 'schedule',
    tasks: added.data.tasks,
    events: [{ id: 'e1', title: 'Morning Class', date: '2026-11-29', startTime: '08:30', endTime: '10:00' }],
    id,
    nowIso: '2026-11-29T08:00:00Z',
  });
  assert.equal(sched.ok, true);
  assert.equal(sched.data.scheduled.startTime, '10:00');
  assert.equal(sched.data.scheduled.endTime, '11:00');

  const mirrored = run({
    action: 'mirrorDeadlines',
    tasks: [],
    events: [{ id: 'c1', title: 'Lab 4 Due', date: '2026-12-03', startTime: '09:00', endTime: '09:30', category: 'deadline', externalId: 'uid-1' }],
  });
  assert.equal(mirrored.ok, true);
  assert.equal(mirrored.data.addedCount, 1);
  const mirroredAgain = run({
    action: 'mirrorDeadlines',
    tasks: mirrored.data.tasks,
    events: [{ id: 'c1', title: 'Lab 4 Due', date: '2026-12-03', startTime: '09:00', endTime: '09:30', category: 'deadline', externalId: 'uid-1' }],
  });
  assert.equal(mirroredAgain.data.addedCount, 0);
});

test('tasks module: standalone stdin/stdout execution', () => {
  const out = execFileSync(process.execPath, ['src/modules/tasks/index.mjs'], {
    input: JSON.stringify({ action: 'stats', tasks: [] }),
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.total, 0);
});
