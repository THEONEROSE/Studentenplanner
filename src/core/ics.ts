// One iCalendar parser for every feed (MyTimetable, Canvas, rooster, Google, Outlook).
// Per-source rules live in the switch at the bottom; everything else is shared.
import { msg, type Lang } from './i18n/index.ts';
import { addDays, addMinutes, clockTime, isoDate, toMinutes } from './time.ts';
import type { AgendaEvent, Category, Course, Imported } from './types.ts';
import { COLORS, type FeedKind } from './types.ts';

const WINDOW_PAST_DAYS = 7;
const WINDOW_FUTURE_DAYS = 70; // about one Dutch teaching period ahead
const MAX_EVENTS = 400; // the agenda holds 500 across all sources

interface IcsTime { date: string; time: string; allDay: boolean }

const unesc = (v = ''): string =>
  v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
const oneLine = (v: string, max: number): string => v.replace(/\s+/g, ' ').slice(0, max);

function parseTime(raw = ''): IcsTime | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z)?)?$/.exec(raw.trim());
  if (!m) return null;
  const [, y = '', mo = '', d = '', hh, mm = '00', utc] = m;
  if (hh === undefined) return { date: `${y}-${mo}-${d}`, time: '09:00', allDay: true };
  if (!utc) return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}`, allDay: false }; // floating or TZID: shown as-is
  const local = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mm));
  return { date: isoDate(local), time: clockTime(local), allDay: false };
}

/** VEVENT property maps, first occurrence of each property wins. */
export function readVEvents(text: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (line === 'BEGIN:VEVENT') cur = {};
    else if (line === 'END:VEVENT' && cur) {
      out.push(cur);
      cur = null;
    } else if (cur) {
      const colon = line.indexOf(':');
      const key = line.slice(0, colon).split(';')[0]?.toUpperCase() ?? '';
      if (colon > 0 && !(key in cur)) cur[key] = line.slice(colon + 1);
    }
  }
  return out;
}

/** "ENG101 - English" → code ENG101, name English; free-form tags get a short code. */
function courseFromTag(tag: string, index: number): Course {
  const split = /^([A-Za-z0-9._-]{2,14})\s*[-–:]\s*(.+)$/.exec(tag);
  const fallbackCode = tag.replace(/[^A-Za-z0-9\s-]/g, '').trim().split(/\s+/).slice(0, 2).join(' ').toUpperCase().slice(0, 16);
  const slug = tag.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return {
    id: `canvas-${slug || String(index + 1)}`, code: split?.[1]?.toUpperCase() ?? (fallbackCode || 'CANVAS'),
    name: (split?.[2] ?? tag).slice(0, 100), color: COLORS[index % COLORS.length] ?? 'indigo',
    credits: 5, currentGrade: 70, completedTopics: 0, totalTopics: 10,
  };
}

/** Canvas titles end in "[course tag]": strip it and register the course once per tag. */
function canvasCourse(summary: string, courses: Map<string, Course>): { title: string; course?: Course | undefined } {
  const m = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(summary);
  const tag = m?.[2]?.trim();
  if (!tag) return { title: summary };
  const key = tag.toLowerCase();
  if (!courses.has(key) && courses.size < 50) courses.set(key, courseFromTag(tag, courses.size));
  return { title: m?.[1] || summary, course: courses.get(key) };
}

function categoryOf(kind: FeedKind, uid: string, title: string): Category {
  switch (kind) {
    case 'canvas': return /assignment/i.test(uid) || /\b(deadline|inleveren|opdracht|due|quiz|toets)\b/i.test(title) ? 'deadline' : 'class';
    case 'google': case 'outlook': return 'personal';
    case 'mytimetable': case 'portaal': return 'class';
  }
}

/** DTEND on the same day is kept; multi-day events end at 23:59; otherwise a default length. */
function endTimeOf(start: IcsTime, end: IcsTime | null, category: Category): string {
  if (end?.date === start.date && toMinutes(end.time) > toMinutes(start.time)) return end.time;
  if (end && end.date > start.date && !start.allDay) return '23:59';
  return addMinutes(start.time, category === 'deadline' ? 30 : 60);
}

const TEAMS_LINK = /https:\/\/teams\.microsoft\.com\/[^\s<>"]+/i;

function toEvent(v: Record<string, string>, kind: FeedKind, start: IcsTime, title: string): Omit<AgendaEvent, 'externalId' | 'courseId'> {
  const category = categoryOf(kind, v.UID ?? '', title);
  const location = oneLine(unesc(v.LOCATION), 120);
  const notes = unesc(v.DESCRIPTION).slice(0, 500);
  const joinUrl = TEAMS_LINK.exec(`${notes} ${location}`)?.[0];
  return {
    id: crypto.randomUUID(), title, date: start.date, startTime: start.time, endTime: endTimeOf(start, parseTime(v.DTEND), category),
    category, source: kind, joinUrl, location: location || (joinUrl ? 'Microsoft Teams' : undefined), notes: notes || undefined,
  };
}

/** Recurring series reuse one UID, but agenda de-duplication keys on externalId: make each occurrence unique. */
function occurrenceId(used: Set<string>, rawUid: string, start: IcsTime): string | null {
  const uid = rawUid.slice(0, 160);
  const id = used.has(uid) ? `${uid}@${start.date}T${start.time}` : uid;
  if (used.has(id)) return null;
  used.add(uid).add(id);
  return id;
}

export function parseIcs(text: string, kind: FeedKind, now = new Date(), lang: Lang = 'en'): Imported & { skipped: number } {
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error(msg(lang).errors.notIcs);
  const from = isoDate(addDays(now, -WINDOW_PAST_DAYS));
  const to = isoDate(addDays(now, WINDOW_FUTURE_DAYS));
  const courses = new Map<string, Course>();
  const usedIds = new Set<string>();
  const events: AgendaEvent[] = [];
  let skipped = 0;

  for (const v of readVEvents(text)) {
    const start = parseTime(v.DTSTART);
    const summary = oneLine(unesc(v.SUMMARY), 160);
    if (!start || !summary || /^CANCELLED$/i.test(v.STATUS?.trim() ?? '')) continue;
    const { title, course } = kind === 'canvas' ? canvasCourse(summary, courses) : { title: summary, course: undefined };
    if (start.date < from || start.date > to || events.length >= MAX_EVENTS) {
      skipped++;
      continue;
    }
    const externalId = occurrenceId(usedIds, v.UID?.trim() || `${kind}-${start.date}-${start.time}-${title}`, start);
    if (externalId) events.push({ ...toEvent(v, kind, start, title), externalId, courseId: course?.id });
  }
  events.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  return { events, courses: [...courses.values()], skipped };
}
