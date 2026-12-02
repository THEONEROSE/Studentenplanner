export const ALLOWED_CALENDAR_HOSTS = [
  // Google & Microsoft
  'calendar.google.com',
  'outlook.office365.com',
  'outlook.office.com',
  'outlook.live.com',
  // Dutch MBO / HBO / WO & PortaalvoorTalent (ROCvA / ROCvF)
  '.myx.nl',
  '.eduarte.nl',
  '.rocva.nl',
  '.rocf.nl',
  '.talnet.nl',
  '.xedule.nl',
  '.somtoday.nl',
  '.magister.net',
  '.zermelo.nl',
  '.osiris-student.nl',
  '.datanose.nl',
  // MyTimetable (Semestry/Eveoh) at Dutch universities; keep in sync with
  // src/modules/mytimetable/index.mjs (a test checks every host there is allowed here).
  'timetables.eur.nl',
  'mytimetable.hhs.nl',
  'rooster.hva.nl',
  'mytimetable.hva.nl',
  'rooster.universiteitleiden.nl',
  'persoonlijkrooster.ru.nl',
  'rooster.ru.nl',
  'mytimetable.tudelft.nl',
  'mytimetable.umcutrecht.nl',
  'mytimetable.uu.nl',
  'rooster.uva.nl',
  'mytimetable.uva.nl',
  'rooster.vu.nl',
  // LMS & Timetabling
  '.instructure.com',
  '.canvaslms.com',
  'canvas.uva.nl',
  'canvas.vu.nl',
  'canvas.hu.nl',
  'canvas.hva.nl',
  'canvas.utwente.nl',
  'canvas.tue.nl',
  'canvas.eur.nl',
  '.brightspace.com',
  '.blackboard.com',
  '.webuntis.com',
  '.timeedit.net',
  '.icloud.com',
];

export function isAllowedCalendarHost(hostname, extraCsv = '') {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  const extras = String(extraCsv || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [...ALLOWED_CALENDAR_HOSTS, ...extras].some((rule) =>
    rule.startsWith('.') ? host === rule.slice(1) || host.endsWith(rule) : host === rule
  );
}
