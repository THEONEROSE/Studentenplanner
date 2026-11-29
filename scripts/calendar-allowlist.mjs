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
