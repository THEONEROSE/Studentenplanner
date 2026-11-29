import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { run } from '../../src/modules/canvas/index.mjs';

const SAMPLE_ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:event-assignment-1',
  'DTSTART;VALUE=DATE:20261201',
  'SUMMARY:Sprint Report Due [ICT-204: Software Engineering]',
  'LOCATION:Room B2.14',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:event-class-2',
  'DTSTART:20261202T100000',
  'DTEND:20261202T113000',
  'SUMMARY:Workshop [ICT 204: Software Engineering]',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('canvas module: parses courses with unique IDs and non-zero endTime for all-day deadlines', () => {
  const res = run({ action: 'parseIcs', icsText: SAMPLE_ICS, nowIso: '2026-11-29T12:00:00Z' });
  assert.equal(res.ok, true);
  assert.equal(res.data.events.length, 2);
  assert.equal(res.data.courses.length, 2);
  assert.notEqual(res.data.courses[0].id, res.data.courses[1].id);
  const hw = res.data.events.find((e) => e.title === 'Sprint Report Due');
  assert.equal(hw.category, 'deadline');
  assert.equal(hw.startTime, '09:00');
  assert.equal(hw.endTime, '09:30');
});

test('canvas module: standalone stdin/stdout execution rejects invalid ICS', () => {
  assert.throws(() => {
    execFileSync(process.execPath, ['src/modules/canvas/index.mjs'], {
      input: JSON.stringify({ action: 'parseIcs', icsText: 'NOT_ICS' }),
      encoding: 'utf8',
    });
  });
});
