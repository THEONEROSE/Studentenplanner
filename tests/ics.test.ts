import assert from 'node:assert/strict';
import test from 'node:test';
import { ALLOWED_CALENDAR_HOSTS, isAllowedCalendarHost } from '../src/core/allowlist.ts';
import { parseIcs, readVEvents } from '../src/core/ics.ts';
import { MYTIMETABLE_HOSTS, UNIVERSITIES, normalizeFeedUrl } from '../src/core/mytimetable.ts';

const NOW = new Date('2026-12-02T12:00:00');
const vevent = (...lines: string[]): string => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
const ics = (...events: string[]): string => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n');

const MYTIMETABLE = ics(
  vevent('UID:act-1', 'DTSTART;TZID=Europe/Amsterdam:20261203T090000', 'DTEND;TZID=Europe/Amsterdam:20261203T104500',
    'SUMMARY:Lecture - Linear Algebra\\, part 2', 'LOCATION:Ruppert - Blauw', 'DESCRIPTION:Course: WISB101\\nStaff: Dr. Jansen'),
  vevent('UID:act-2', 'DTSTART:20261204T130000Z', 'DTEND:20261204T150000Z', 'SUMMARY:Werkcollege met een titel die over', '  meerdere regels is gevouwen'),
  vevent('UID:series-7', 'DTSTART:20261207T110000', 'DTEND:20261207T123000', 'SUMMARY:Practicum'),
  vevent('UID:series-7', 'DTSTART:20261214T110000', 'DTEND:20261214T123000', 'SUMMARY:Practicum'),
  vevent('UID:series-7', 'DTSTART:20261214T110000', 'DTEND:20261214T123000', 'SUMMARY:Practicum'),
  vevent('UID:gone', 'STATUS:CANCELLED', 'DTSTART:20261205T090000', 'SUMMARY:Cancelled lecture'),
  vevent('UID:old', 'DTSTART:20260901T090000', 'SUMMARY:Last semester'),
  vevent('UID:no-end', 'DTSTART:20261208T150000', 'SUMMARY:Tentamen'),
);

test('ics: MyTimetable feed parses folding, escapes, UTC, cancellations, window and UID reuse', () => {
  const { events, skipped } = parseIcs(MYTIMETABLE, 'mytimetable', NOW);
  assert.deepEqual(events.map((e) => `${e.date} ${e.startTime}-${e.endTime} ${e.title}`), [
    '2026-12-03 09:00-10:45 Lecture - Linear Algebra, part 2',
    `2026-12-04 ${new Date(Date.UTC(2026, 11, 4, 13)).toTimeString().slice(0, 5)}-${new Date(Date.UTC(2026, 11, 4, 15)).toTimeString().slice(0, 5)} Werkcollege met een titel die over meerdere regels is gevouwen`,
    '2026-12-07 11:00-12:30 Practicum',
    '2026-12-08 15:00-16:00 Tentamen',
    '2026-12-14 11:00-12:30 Practicum',
  ]);
  assert.equal(skipped, 1);
  assert.equal(events[0]?.notes, 'Course: WISB101\nStaff: Dr. Jansen');
  assert.equal(new Set(events.map((e) => e.externalId)).size, events.length);
  assert.ok(events.every((e) => e.source === 'mytimetable' && e.category === 'class'));
});

test('ics: Canvas tags become courses and deadlines; Teams links become join URLs', () => {
  const canvas = parseIcs(ics(
    vevent('UID:event-assignment-1', 'DTSTART;VALUE=DATE:20261205', 'SUMMARY:Essay draft [ENG101 - English Writing]'),
    vevent('UID:event-2', 'DTSTART:20261206T100000', 'DTEND:20261206T110000', 'SUMMARY:Seminar [ENG101 - English Writing]'),
  ), 'canvas', NOW);
  assert.deepEqual(canvas.courses.map((c) => [c.id, c.code, c.name]), [['canvas-eng101-english-writing', 'ENG101', 'English Writing']]);
  assert.deepEqual(canvas.events.map((e) => [e.title, e.category, e.courseId]), [
    ['Essay draft', 'deadline', 'canvas-eng101-english-writing'], ['Seminar', 'class', 'canvas-eng101-english-writing'],
  ]);
  const outlook = parseIcs(ics(vevent('DTSTART:20261203T090000', 'SUMMARY:Standup', 'DESCRIPTION:Join: https://teams.microsoft.com/l/meetup-join/abc')), 'outlook', NOW);
  assert.deepEqual(outlook.events.map((e) => [e.joinUrl, e.location]), [['https://teams.microsoft.com/l/meetup-join/abc', 'Microsoft Teams']]);
  assert.throws(() => parseIcs('<html>', 'google', NOW), /not a valid iCalendar/);
  assert.equal(readVEvents(ics(vevent('X-A;LANG=nl:een', 'X-A:twee')))[0]?.['X-A'], 'een');
});

test('mytimetable: links are normalised, wrong ones explained', () => {
  const ok = normalizeFeedUrl('webcal://mytimetable.uva.nl/ical?token=abc#x', 'uva');
  assert.deepEqual(ok.ok && ok.value.url, 'https://rooster.uva.nl/ical?token=abc');
  const cases: [string, string | undefined, RegExp][] = [
    ['', undefined, /Paste your personal/],
    ['https://evil.example/ical', undefined, /not a supported MyTimetable site/],
    ['https://rooster.vu.nl/ical?t=1', 'uva', /belongs to Vrije Universiteit/],
    ['https://rooster.uva.nl/schedule', undefined, /MyTimetable website, not your calendar link/],
    ['https://user:pw@rooster.uva.nl/ical', undefined, /username or password/],
    ['https://rooster.uva.nl:8443/ical', undefined, /standard HTTPS port/],
    ['ftp://rooster.uva.nl/ical', undefined, /start with https/],
  ];
  for (const [raw, uni, error] of cases) {
    const r = normalizeFeedUrl(raw, uni);
    assert.ok(!r.ok && error.test(r.error), `${raw} → ${JSON.stringify(r)}`);
  }
});

test('allowlist: every MyTimetable host is allowed, lookalikes are not', () => {
  assert.equal(new Set(UNIVERSITIES.map((u) => u.id)).size, UNIVERSITIES.length);
  for (const host of MYTIMETABLE_HOSTS) assert.ok(ALLOWED_CALENDAR_HOSTS.includes(host));
  assert.ok(isAllowedCalendarHost('school.instructure.com'));
  assert.ok(isAllowedCalendarHost('ROOSTER.UVA.NL.'));
  assert.ok(!isAllowedCalendarHost('evilinstructure.com'));
  assert.ok(!isAllowedCalendarHost('rooster.uva.nl.evil.com'));
  assert.ok(isAllowedCalendarHost('cal.example.org', ' cal.example.org '));
});
