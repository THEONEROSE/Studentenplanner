import { MYTIMETABLE_HOSTS } from './mytimetable.ts';

/** Hosts the ICS proxy may fetch. A leading dot also allows every subdomain. */
export const ALLOWED_CALENDAR_HOSTS: readonly string[] = [
  'calendar.google.com', 'outlook.office365.com', 'outlook.office.com', 'outlook.live.com', '.icloud.com',
  // Dutch MBO/HBO/WO rosters (PortaalvoorTalent/MyX, Eduarte, Magister, Zermelo, ...)
  '.myx.nl', '.eduarte.nl', '.rocva.nl', '.rocf.nl', '.talnet.nl', '.xedule.nl', '.somtoday.nl',
  '.magister.net', '.zermelo.nl', '.osiris-student.nl', '.datanose.nl',
  ...MYTIMETABLE_HOSTS,
  // LMS and timetabling
  '.instructure.com', '.canvaslms.com', 'canvas.uva.nl', 'canvas.vu.nl', 'canvas.hu.nl', 'canvas.hva.nl',
  'canvas.utwente.nl', 'canvas.tue.nl', 'canvas.eur.nl', '.brightspace.com', '.blackboard.com', '.webuntis.com', '.timeedit.net',
];

export function isAllowedCalendarHost(hostname: string, extraCsv = ''): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  const extras = extraCsv.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return host !== '' && [...ALLOWED_CALENDAR_HOSTS, ...extras].some((rule) =>
    rule.startsWith('.') ? host === rule.slice(1) || host.endsWith(rule) : host === rule);
}
