import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { run } from '../../src/modules/agenda/index.mjs';

test('agenda module: add, endTime clamp, clashes, freeWindows, and courseIdRemap', () => {
  const a1 = run({
    action: 'add',
    events: [],
    event: { title: 'Lecture A', date: '2026-11-30', startTime: '10:00', endTime: '11:30', category: 'class' },
  });
  assert.equal(a1.ok, true);

  const a2 = run({
    action: 'add',
    events: a1.data.events,
    event: { title: 'Overlap B', date: '2026-11-30', startTime: '11:00', endTime: '10:00', category: 'study' },
  });
  assert.equal(a2.ok, true);
  assert.equal(a2.data.added.endTime, '11:30');

  const clashes = run({ action: 'clashes', events: a2.data.events });
  assert.equal(clashes.ok, true);
  assert.equal(clashes.data.clashes.length, 1);

  const free = run({ action: 'freeWindows', events: a2.data.events, date: '2026-11-30' });
  assert.equal(free.ok, true);
  assert.equal(free.data.windows[0].startTime, '09:00');
  assert.equal(free.data.windows[0].endTime, '10:00');

  const imp = run({
    action: 'importBatch',
    events: a2.data.events,
    incoming: [{ title: 'Canvas HW', date: '2026-12-01', startTime: '14:00', courseId: 'canvas-ict', source: 'canvas' }],
    replaceSource: 'canvas',
    courseIdRemap: { 'canvas-ict': 'manual-1' },
  });
  assert.equal(imp.ok, true);
  const canvasEv = imp.data.events.find((e) => e.title === 'Canvas HW');
  assert.equal(canvasEv.courseId, 'manual-1');
});

test('agenda module: standalone stdin/stdout execution', () => {
  const out = execFileSync(process.execPath, ['src/modules/agenda/index.mjs'], {
    input: JSON.stringify({ action: 'freeWindows', events: [], date: '2026-11-30' }),
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.windows[0].durationMinutes, 660);
});
