import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { run } from '../../src/modules/courses/index.mjs';

test('courses module: add, deduplicate batch with idRemap, and remove', () => {
  const added = run({
    action: 'add',
    courses: [],
    course: { id: 'manual-1', code: 'ICT 204', name: 'Software Dev' },
  });
  assert.equal(added.ok, true);
  assert.equal(added.data.courses.length, 1);

  const imported = run({
    action: 'importBatch',
    courses: added.data.courses,
    incoming: [
      { id: 'canvas-ict-204', code: 'ict 204', name: 'Duplicate Code' },
      { id: 'canvas-math', code: 'MATH 101', name: 'Calculus' },
      { id: 'canvas-math', code: 'MATH 102', name: 'Linear Algebra' },
    ],
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.data.addedCount, 2);
  assert.equal(imported.data.idRemap['canvas-ict-204'], 'manual-1');
  const ids = imported.data.courses.map((c) => c.id);
  assert.equal(new Set(ids).size, 3);

  const removed = run({ action: 'remove', courses: imported.data.courses, idOrCode: 'MATH 101' });
  assert.equal(removed.ok, true);
  assert.equal(removed.data.removedCount, 1);
});

test('courses module: standalone stdin/stdout execution', () => {
  const out = execFileSync(process.execPath, ['src/modules/courses/index.mjs'], {
    input: JSON.stringify({ action: 'add', courses: [], course: { code: 'CS 101', name: 'Intro CS' } }),
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.added.code, 'CS 101');
});
