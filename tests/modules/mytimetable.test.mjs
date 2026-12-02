import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  run,
  UNIVERSITIES,
  MYTIMETABLE_HOSTS,
  normalizeFeedUrl,
  parseMyTimetableIcs,
} from '../../src/modules/mytimetable/index.mjs';
import { isAllowedCalendarHost } from '../../scripts/calendar-allowlist.mjs';
import { runCli } from '../../cli/studentplanner.mjs';
import { run as runState } from '../../src/modules/state/index.mjs';

const NOW = new Date('2026-12-02T12:00:00');

const SAMPLE_ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Eveoh//MyTimetable//EN',
  'BEGIN:VEVENT',
  'UID:act-1001@mytimetable',
  'DTSTART;TZID=Europe/Amsterdam:20261203T090000',
  'DTEND;TZID=Europe/Amsterdam:20261203T104500',
  'SUMMARY:Lecture - Linear Algebra\\, part 2',
  'LOCATION:Ruppert - Blauw',
  'DESCRIPTION:Course: WISB101\\nStaff: Dr. Jansen',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:act-1002@mytimetable',
  'DTSTART:20261204T130000Z',
  'DTEND:20261204T150000Z',
  'SUMMARY:Werkcollege Statistiek (groep 3) met een hele lange titel die over',
  '  meerdere regels is gevouwen',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:series-7',
  'DTSTART;TZID=Europe/Amsterdam:20261207T110000',
  'DTEND;TZID=Europe/Amsterdam:20261207T123000',
  'SUMMARY:Practicum',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:series-7',
  'DTSTART;TZID=Europe/Amsterdam:20261214T110000',
  'DTEND;TZID=Europe/Amsterdam:20261214T123000',
  'SUMMARY:Practicum',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:cancelled-1',
  'STATUS:CANCELLED',
  'DTSTART;TZID=Europe/Amsterdam:20261205T090000',
  'SUMMARY:Cancelled lecture',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:old-1',
  'DTSTART;TZID=Europe/Amsterdam:20260901T090000',
  'SUMMARY:Last semester',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:far-1',
  'DTSTART;TZID=Europe/Amsterdam:20270601T090000',
  'SUMMARY:Far future',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:no-end-1',
  'DTSTART;TZID=Europe/Amsterdam:20261208T150000',
  'SUMMARY:Tentamen Statistiek',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('mytimetable: every university host and alias is accepted by the ICS proxy allowlist', () => {
  assert.ok(UNIVERSITIES.length >= 10);
  for (const host of MYTIMETABLE_HOSTS) {
    assert.equal(isAllowedCalendarHost(host), true, `${host} must be in scripts/calendar-allowlist.mjs`);
  }
  assert.equal(new Set(UNIVERSITIES.map((u) => u.id)).size, UNIVERSITIES.length, 'ids are unique');
});

test('mytimetable: normalizeFeedUrl handles webcal, missing scheme, aliases and fragments', () => {
  assert.equal(
    normalizeFeedUrl('webcal://rooster.uva.nl/ical?x=1&token=abc').url,
    'https://rooster.uva.nl/ical?x=1&token=abc'
  );
  assert.equal(normalizeFeedUrl('  rooster.ru.nl/ical?t=2  ').url, 'https://persoonlijkrooster.ru.nl/ical?t=2');
  const alias = normalizeFeedUrl('https://mytimetable.uva.nl/ical?token=abc#x');
  assert.equal(alias.url, 'https://rooster.uva.nl/ical?token=abc');
  assert.equal(alias.university.id, 'uva');
  assert.equal(normalizeFeedUrl('http://mytimetable.uu.nl/ical?t=1').url, 'https://mytimetable.uu.nl/ical?t=1');
});

test('mytimetable: normalizeFeedUrl rejects non-feed pages, unknown hosts, wrong university and credentials', () => {
  assert.throws(() => normalizeFeedUrl(''), /Paste your personal/);
  assert.throws(() => normalizeFeedUrl('https://mytimetable.uu.nl/schedule'), /not your calendar link/);
  assert.throws(() => normalizeFeedUrl('https://mytimetable.tudelft.nl/'), /not your calendar link/);
  assert.throws(() => normalizeFeedUrl('https://evil.example.com/ical?t=1'), /not a supported MyTimetable site/);
  assert.throws(() => normalizeFeedUrl('https://mytimetable.uu.nl.evil.com/ical'), /not a supported/);
  assert.throws(() => normalizeFeedUrl('https://rooster.uva.nl/ical?t=1', 'vu'), /belongs to University of Amsterdam/);
  assert.throws(() => normalizeFeedUrl('https://a:b@rooster.uva.nl/ical'), /username or password/);
  assert.throws(() => normalizeFeedUrl('https://rooster.uva.nl:8443/ical'), /standard HTTPS port/);
  assert.throws(() => normalizeFeedUrl('javascript:alert(1)'), /not a valid link|start with https/);
});

test('mytimetable: parses timezones, folded lines, escapes, cancellations and the date window', () => {
  const { events, skippedOutsideWindow, window } = parseMyTimetableIcs(SAMPLE_ICS, NOW);
  assert.equal(window.from, '2026-11-25');
  assert.equal(window.to, '2027-02-10');
  assert.equal(skippedOutsideWindow, 2, 'last semester and far-future events are skipped');
  assert.equal(events.some((e) => e.title === 'Cancelled lecture'), false);
  assert.equal(events.length, 5);

  const lecture = events.find((e) => e.externalId === 'act-1001@mytimetable');
  assert.deepEqual(
    { title: lecture.title, date: lecture.date, startTime: lecture.startTime, endTime: lecture.endTime },
    { title: 'Lecture - Linear Algebra, part 2', date: '2026-12-03', startTime: '09:00', endTime: '10:45' }
  );
  assert.equal(lecture.location, 'Ruppert - Blauw');
  assert.equal(lecture.notes, 'Course: WISB101\nStaff: Dr. Jansen');
  assert.equal(lecture.source, 'mytimetable');
  assert.equal(lecture.category, 'class');

  const folded = events.find((e) => e.externalId === 'act-1002@mytimetable');
  assert.match(folded.title, /gevouwen$/);
  assert.equal(folded.date, '2026-12-04');

  const noEnd = events.find((e) => e.title === 'Tentamen Statistiek');
  assert.equal(noEnd.endTime, '16:00', 'missing DTEND defaults to one hour');

  // Dates are sorted
  const keys = events.map((e) => e.date + e.startTime);
  assert.deepEqual(keys, [...keys].sort());
});

test('mytimetable: a UID reused across sessions keeps every occurrence with unique externalIds', () => {
  const { events } = parseMyTimetableIcs(SAMPLE_ICS, NOW);
  const practica = events.filter((e) => e.title === 'Practicum');
  assert.equal(practica.length, 2);
  assert.notEqual(practica[0].externalId, practica[1].externalId);
});

test('mytimetable: run() contract and standalone stdin/stdout execution', () => {
  assert.equal(run({ action: 'universities' }).ok, true);
  assert.equal(run({ action: 'parseIcs', icsText: 'NOPE' }).ok, false);
  assert.equal(run({ action: 'parseIcs', icsText: SAMPLE_ICS, nowIso: 'not-a-date' }).ok, false);
  assert.equal(run({ action: 'bogus' }).ok, false);
  assert.equal(run(null).ok, false);

  const out = execFileSync(process.execPath, ['src/modules/mytimetable/index.mjs'], {
    input: JSON.stringify({ action: 'normalizeUrl', url: 'webcal://mytimetable.tudelft.nl/ical?t=1' }),
    encoding: 'utf8',
  });
  assert.equal(JSON.parse(out).data.url, 'https://mytimetable.tudelft.nl/ical?t=1');
  assert.throws(() =>
    execFileSync(process.execPath, ['src/modules/mytimetable/index.mjs'], {
      input: JSON.stringify({ action: 'parseIcs', icsText: 'NOT_ICS' }),
      encoding: 'utf8',
      stdio: 'pipe',
    })
  );
});

test('mytimetable: CLI import replaces previous MyTimetable events and keeps other sources', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-mtt-'));
  const store = path.join(dir, 'store.json');
  const ics = path.join(dir, 'feed.ics');
  fs.writeFileSync(ics, SAMPLE_ICS);
  await runCli(['--store', store, 'init']);
  await runCli(['--store', store, 'agenda', 'add', '--title', 'Gym', '--date', '2026-12-03', '--start', '18:00']);

  const first = await runCli(['--store', store, '--json', 'mytimetable', 'import', ics, '--now', '2026-12-02']);
  assert.equal(first.data.syncedEvents, 5);
  const second = await runCli(['--store', store, '--json', 'mytimetable', 'import', ics, '--now', '2026-12-02']);
  assert.equal(second.data.syncedEvents, 5, 're-import replaces rather than duplicates');

  const loaded = await runState({ action: 'loadFile', filePath: store });
  assert.equal(loaded.ok, true);
  const events = loaded.data.events;
  assert.equal(events.filter((e) => e.source === 'mytimetable').length, 5);
  assert.ok(events.some((e) => e.title === 'Gym'), 'manual events survive');

  const check = await runCli(['--store', store, '--json', 'mytimetable', 'check', 'webcal://rooster.vu.nl/ical?t=9']);
  assert.equal(check.data.university.id, 'vu');
  const unis = await runCli(['--store', store, 'mytimetable', 'universities']);
  assert.match(unis.output, /mytimetable\.tudelft\.nl/);
  fs.rmSync(dir, { recursive: true, force: true });
});
