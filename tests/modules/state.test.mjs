import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { run } from '../../src/modules/state/index.mjs';

test('state module: seed, validate, backup round-trip, and sessionApiKeys sanitization', async () => {
  const seeded = await run({ action: 'seed' });
  assert.equal(seeded.ok, true);
  assert.deepEqual(seeded.data.courses, []);

  const validated = await run({
    action: 'validate',
    candidate: { userName: '  Ada  ', courses: [], events: [], tasks: [] },
    sessionApiKeys: null,
  });
  assert.equal(validated.ok, true);
  assert.equal(validated.data.userName, 'Ada');
  assert.deepEqual(validated.data.aiSettings.apiKeys, {});

  const exported = await run({ action: 'exportBackup', state: validated.data });
  assert.equal(exported.ok, true);
  const imported = await run({ action: 'importBackup', rawJson: exported.data.json });
  assert.equal(imported.ok, true);
  assert.equal(imported.data.userName, 'Ada');

  const futureSchema = await run({
    action: 'importBackup',
    rawJson: JSON.stringify({ schemaVersion: 99, data: validated.data }),
  });
  assert.equal(futureSchema.ok, false);
});

test('state module: standalone stdin/stdout execution', () => {
  const out = execFileSync(process.execPath, ['src/modules/state/index.mjs'], {
    input: JSON.stringify({ action: 'seed' }),
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.userName, 'Student');
});
