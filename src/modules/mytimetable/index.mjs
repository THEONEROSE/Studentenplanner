// MyTimetable (Semestry/Eveoh) calendar sync for Dutch universities.
//
// Students get a personal, auto-updating iCal link from MyTimetable's "Connect calendar" /
// "Agenda koppelen" button. That link has the shape https://<host>/ical?...&token=<personal code>.
// This module knows which hosts belong to which institution, turns whatever the student pasted
// into a fetchable HTTPS URL, and parses the feed into agenda events.
import { formatISODate, safeJsonParse } from '../state/index.mjs';
import { minutesToTime, timeToMinutes } from '../agenda/index.mjs';

// Verified 2026-12-02: each `host` serves a page titled "MyTimetable" (VU: "VU Rooster", HvA:
// "HvA Timetables", same product). `aliases` 301-redirect to `host` with path and query intact;
// the ICS proxy refuses redirects, so aliases are rewritten to `host` before fetching.
export const UNIVERSITIES = [
  { id: 'eur', name: 'Erasmus University Rotterdam', host: 'timetables.eur.nl', aliases: [] },
  { id: 'hhs', name: 'The Hague University of Applied Sciences (HHs)', host: 'mytimetable.hhs.nl', aliases: [] },
  { id: 'hva', name: 'Amsterdam University of Applied Sciences (HvA)', host: 'rooster.hva.nl', aliases: ['mytimetable.hva.nl'] },
  { id: 'leiden', name: 'Leiden University', host: 'rooster.universiteitleiden.nl', aliases: [] },
  { id: 'ru', name: 'Radboud University', host: 'persoonlijkrooster.ru.nl', aliases: ['rooster.ru.nl'] },
  { id: 'tudelft', name: 'TU Delft', host: 'mytimetable.tudelft.nl', aliases: [] },
  { id: 'umcu', name: 'UMC Utrecht', host: 'mytimetable.umcutrecht.nl', aliases: [] },
  { id: 'uu', name: 'Utrecht University', host: 'mytimetable.uu.nl', aliases: [] },
  { id: 'uva', name: 'University of Amsterdam (UvA)', host: 'rooster.uva.nl', aliases: ['mytimetable.uva.nl'] },
  { id: 'vu', name: 'Vrije Universiteit Amsterdam (VU)', host: 'rooster.vu.nl', aliases: [] },
];

/** Every hostname the ICS proxy must accept for MyTimetable feeds (canonical hosts + aliases). */
export const MYTIMETABLE_HOSTS = UNIVERSITIES.flatMap((u) => [u.host, ...u.aliases]);

// Pages students commonly copy by mistake instead of the personal calendar link.
const NON_FEED_PATHS = new Set(['', '/', '/schedule', '/m', '/help', '/login', '/link', '/settings']);

const WINDOW_PAST_DAYS = 7;
const WINDOW_FUTURE_DAYS = 70; // about one Dutch teaching period (8-10 weeks) ahead
const MAX_EVENTS = 400; // the agenda holds 500 events in total across all sources

export function findUniversity(idOrHost) {
  const key = String(idOrHost || '').trim().toLowerCase();
  if (!key) return null;
  return UNIVERSITIES.find((u) => u.id === key || u.host === key || u.aliases.includes(key)) || null;
}

/**
 * Turn a pasted MyTimetable link into the HTTPS URL to fetch.
 * Accepts webcal:// (what "Connect calendar" often hands out) and alias hosts.
 */
export function normalizeFeedUrl(raw, expectedUniversityId) {
  let text = String(raw || '').trim();
  if (!text) throw new Error('Paste your personal MyTimetable calendar link first.');
  if (text.length > 2048) throw new Error('That link is too long to be a MyTimetable calendar link.');
  text = text.replace(/^webcals?:\/\//i, 'https://');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;

  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error('That is not a valid link. Copy the full link from MyTimetable.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('MyTimetable links start with https:// or webcal://.');
  }
  if (url.username || url.password) throw new Error('Links with a username or password are not allowed.');
  if (url.port && url.port !== '443') throw new Error('MyTimetable links use the standard HTTPS port.');

  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const uni = findUniversity(host);
  if (!uni) {
    throw new Error(
      `${host} is not a supported MyTimetable site. Supported: ${UNIVERSITIES.map((u) => u.name).join(', ')}.`
    );
  }
  if (expectedUniversityId && uni.id !== expectedUniversityId) {
    const chosen = findUniversity(expectedUniversityId);
    throw new Error(
      `This link belongs to ${uni.name}${chosen ? `, but ${chosen.name} is selected` : ''}. Pick the right university or paste the right link.`
    );
  }
  const path = url.pathname.replace(/\/+$/, '');
  if (NON_FEED_PATHS.has(path)) {
    throw new Error(
      'That is the MyTimetable website, not your calendar link. In MyTimetable, log in, click "Connect calendar" (Agenda koppelen) and copy the link it shows.'
    );
  }

  url.protocol = 'https:';
  url.hostname = uni.host;
  url.hash = '';
  return { url: url.toString(), university: { id: uni.id, name: uni.name, host: uni.host } };
}

function unescapeIcsText(val) {
  return String(val || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime(raw) {
  const val = String(raw || '').trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
  if (dateOnly) return { date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`, time: '09:00', isDateOnly: true };
  const dt = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(val);
  if (!dt) return null;
  const [, y, m, d, hh, mm, ss = '00', isUtc] = dt;
  if (isUtc) {
    const utc = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
    return {
      date: formatISODate(utc),
      time: `${String(utc.getHours()).padStart(2, '0')}:${String(utc.getMinutes()).padStart(2, '0')}`,
      isDateOnly: false,
    };
  }
  // Floating or TZID=Europe/Amsterdam: shown as-is, which is right for students in the Netherlands.
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}`, isDateOnly: false };
}

/** Parse a MyTimetable iCal feed into agenda events (source 'mytimetable'). */
export function parseMyTimetableIcs(icsText, now = new Date()) {
  if (typeof icsText !== 'string' || !icsText.includes('BEGIN:VCALENDAR')) {
    throw new Error('Input is not a valid iCalendar (.ics) feed.');
  }
  const lines = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);

  const min = new Date(now);
  min.setDate(min.getDate() - WINDOW_PAST_DAYS);
  const max = new Date(now);
  max.setDate(max.getDate() + WINDOW_FUTURE_DAYS);
  const minIso = formatISODate(min);
  const maxIso = formatISODate(max);

  const events = [];
  const seen = new Set();
  const uidsUsed = new Set();
  let skippedOutsideWindow = 0;
  let inEvent = false;
  let cur = {};

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      cur = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      if (/^CANCELLED$/i.test(String(cur.STATUS || '').trim())) continue;
      const title = unescapeIcsText(cur.SUMMARY).replace(/\s+/g, ' ').slice(0, 160);
      const start = cur.DTSTART ? parseIcsDateTime(cur.DTSTART) : null;
      if (!title || !start) continue;
      if (start.date < minIso || start.date > maxIso) {
        skippedOutsideWindow++;
        continue;
      }
      const end = cur.DTEND ? parseIcsDateTime(cur.DTEND) : null;
      let endTime;
      if (end && end.date === start.date && timeToMinutes(end.time) > timeToMinutes(start.time)) endTime = end.time;
      else if (end && end.date > start.date && !start.isDateOnly) endTime = '23:59';
      else endTime = minutesToTime(timeToMinutes(start.time) + 60);

      // Agenda import de-duplicates on externalId alone, so a UID reused across sessions
      // (recurring series) gets the occurrence's date and time appended.
      const uid = String(cur.UID || '').trim().slice(0, 160);
      const baseId = uid || `mytimetable-${start.date}-${start.time}-${title}`.slice(0, 160);
      const occurrenceKey = `${baseId}|${start.date}|${start.time}`;
      if (seen.has(occurrenceKey)) continue;
      seen.add(occurrenceKey);
      const externalId = uidsUsed.has(baseId) ? `${baseId}@${start.date}T${start.time}` : baseId;
      uidsUsed.add(baseId);

      const location = unescapeIcsText(cur.LOCATION).replace(/\s+/g, ' ').slice(0, 120);
      const description = unescapeIcsText(cur.DESCRIPTION).slice(0, 500);
      events.push({
        title,
        date: start.date,
        startTime: start.time,
        endTime,
        category: 'class',
        source: 'mytimetable',
        externalId,
        ...(location ? { location } : {}),
        ...(description ? { notes: description } : {}),
      });
      if (events.length >= MAX_EVENTS) break;
      continue;
    }
    if (!inEvent) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).toUpperCase().split(';')[0];
    if (!(key in cur)) cur[key] = line.slice(idx + 1);
  }

  events.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  return { events, skippedOutsideWindow, window: { from: minIso, to: maxIso } };
}

export function run(input) {
  try {
    if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid module input.' };
    if (input.action === 'universities') {
      return { ok: true, data: { universities: UNIVERSITIES.map(({ id, name, host }) => ({ id, name, host })) } };
    }
    if (input.action === 'normalizeUrl') {
      return { ok: true, data: normalizeFeedUrl(input.url, input.universityId) };
    }
    if (input.action === 'parseIcs') {
      const now = input.nowIso ? new Date(input.nowIso) : new Date();
      if (Number.isNaN(now.getTime())) return { ok: false, error: 'Invalid nowIso date.' };
      return { ok: true, data: parseMyTimetableIcs(input.icsText, now) };
    }
    return { ok: false, error: `Unknown mytimetable action: ${String(input.action)}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

if (typeof process !== 'undefined' && process.argv?.[1]) {
  (async () => {
    const [{ default: path }, { fileURLToPath }] = await Promise.all([
      import(/* @vite-ignore */ 'node:path'),
      import(/* @vite-ignore */ 'node:url'),
    ]);
    if (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
      const chunks = [];
      for await (const c of process.stdin) chunks.push(c);
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      const payload = raw ? safeJsonParse(raw) : { action: 'universities' };
      const result = run(payload);
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exit(result.ok ? 0 : 1);
    }
  })();
}
