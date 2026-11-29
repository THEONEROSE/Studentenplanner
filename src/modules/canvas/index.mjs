import { formatISODate, safeJsonParse } from '../state/index.mjs';
import { minutesToTime, timeToMinutes } from '../agenda/index.mjs';

const CANVAS_COLORS = ['indigo', 'emerald', 'violet', 'amber', 'sky', 'rose'];
const MAX_CANVAS_COURSES = 50;

function unescapeIcsText(val) {
  return String(val || '')
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime(raw) {
  const val = String(raw || '').trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
  if (dateOnly) {
    return { date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`, time: '09:00', isDateOnly: true };
  }
  const dt = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(val);
  if (!dt) return null;
  const [, y, m, d, hh, mm, ss = '00', isUtc] = dt;
  if (isUtc) {
    const utcDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
    return {
      date: formatISODate(utcDate),
      time: `${String(utcDate.getHours()).padStart(2, '0')}:${String(utcDate.getMinutes()).padStart(2, '0')}`,
      isDateOnly: false,
    };
  }
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}`, isDateOnly: false };
}

function extractCanvasCourseTag(summary) {
  const match = /\s*\[([^\]]+)\]\s*$/.exec(summary);
  if (!match) return { cleanTitle: summary.trim(), courseTag: null };
  return {
    cleanTitle: summary.slice(0, match.index).trim() || summary.trim(),
    courseTag: match[1].trim(),
  };
}

function splitCourseTagToCodeAndName(tag) {
  const cleaned = tag.trim();
  const sep = /^([A-Za-z0-9._-]{2,14})\s*[-–:]\s*(.+)$/.exec(cleaned);
  if (sep) return { code: sep[1].toUpperCase().slice(0, 20), name: sep[2].trim().slice(0, 100) };
  const code = cleaned.replace(/[^A-Za-z0-9\s-]/g, '').trim().split(/\s+/).slice(0, 2).join(' ').toUpperCase().slice(0, 16) || 'CANVAS';
  return { code, name: cleaned.slice(0, 100) };
}

export function parseCanvasIcs(icsText, now = new Date()) {
  if (typeof icsText !== 'string' || !icsText.includes('BEGIN:VCALENDAR')) {
    throw new Error('Input is not a valid iCalendar (.ics) feed.');
  }
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const minDate = new Date(now);
  minDate.setDate(minDate.getDate() - 7);
  const maxDate = new Date(now);
  maxDate.setDate(maxDate.getDate() + 30);
  const minIso = formatISODate(minDate);
  const maxIso = formatISODate(maxDate);

  const events = [];
  const coursesByTag = new Map();
  const usedIds = new Set();
  let inEvent = false;
  let current = {};

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      const start = current.DTSTART ? parseIcsDateTime(current.DTSTART) : null;
      const end = current.DTEND ? parseIcsDateTime(current.DTEND) : null;
      const rawSummary = current.SUMMARY ? unescapeIcsText(current.SUMMARY) : '';
      if (!rawSummary) continue;

      const { cleanTitle, courseTag } = extractCanvasCourseTag(rawSummary);
      let matchedCourseId;

      if (courseTag) {
        const normKey = courseTag.toLowerCase();
        let course = coursesByTag.get(normKey);
        if (!course && coursesByTag.size < MAX_CANVAS_COURSES) {
          const { code, name } = splitCourseTagToCodeAndName(courseTag);
          const color = CANVAS_COLORS[coursesByTag.size % CANVAS_COLORS.length];
          const slug = normKey.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || String(coursesByTag.size + 1);
          let id = `canvas-${slug}`;
          let suffix = 2;
          while (usedIds.has(id)) id = `canvas-${slug.slice(0, 34)}-${suffix++}`;
          usedIds.add(id);
          course = {
            id,
            code,
            name,
            instructor: 'Canvas LMS',
            room: current.LOCATION ? unescapeIcsText(current.LOCATION).slice(0, 60) : 'Canvas',
            schedule: 'Canvas Feed',
            color,
            credits: 3,
            currentGrade: 85,
            targetGrade: 90,
            completedTopics: 0,
            totalTopics: 10,
          };
          coursesByTag.set(normKey, course);
        }
        matchedCourseId = course?.id;
      }

      if (start && start.date >= minIso && start.date <= maxIso) {
        const uid = current.UID || '';
        const isAssignment = /assignment/i.test(uid) || /\b(deadline|inleveren|opdracht|due|quiz|toets)\b/i.test(cleanTitle);
        const loc = current.LOCATION ? unescapeIcsText(current.LOCATION) : '';
        let endTime;
        if (end && end.date === start.date && timeToMinutes(end.time) > timeToMinutes(start.time)) {
          endTime = end.time;
        } else if (end && end.date > start.date && !start.isDateOnly) {
          endTime = '23:59';
        } else {
          endTime = minutesToTime(timeToMinutes(start.time) + 30);
        }

        events.push({
          title: cleanTitle,
          date: start.date,
          startTime: start.time,
          endTime,
          category: isAssignment ? 'deadline' : 'class',
          source: 'canvas',
          courseId: matchedCourseId,
          externalId: uid || `canvas-${start.date}-${start.time}-${cleanTitle}`,
          location: loc || (courseTag ?? 'Canvas'),
        });
      }
      continue;
    }
    if (!inEvent) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).toUpperCase().split(';')[0];
    current[key] = line.slice(colonIdx + 1);
  }

  return { events, courses: Array.from(coursesByTag.values()) };
}

export function run(input) {
  try {
    if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid module input.' };
    if (input.action === 'parseIcs') {
      const now = input.nowIso ? new Date(input.nowIso) : new Date();
      return { ok: true, data: parseCanvasIcs(input.icsText, now) };
    }
    return { ok: false, error: `Unknown canvas action: ${String(input.action)}` };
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
      const payload = raw ? safeJsonParse(raw) : { action: 'parseIcs', icsText: '' };
      const result = run(payload);
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exit(result.ok ? 0 : 1);
    }
  })();
}
