// MyTimetable (Semestry/Eveoh) at Dutch universities. Students copy a personal, auto-updating
// iCal link from "Connect calendar" (Agenda koppelen): https://<host>/ical?...&token=<code>.
import type { Result } from './types.ts';

export interface University { id: string; name: string; host: string; aliases: readonly string[] }

// Verified 2026-12-02: each host serves MyTimetable. Aliases 301-redirect to `host` with path and
// query intact; the ICS proxy refuses redirects, so aliases are rewritten before fetching.
export const UNIVERSITIES: readonly University[] = [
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

export const MYTIMETABLE_HOSTS = UNIVERSITIES.flatMap((u) => [u.host, ...u.aliases]);

/** Pages students copy by mistake instead of the calendar link. */
const NON_FEED_PATHS = new Set(['', '/', '/schedule', '/m', '/help', '/login', '/link', '/settings']);

export function findUniversity(idOrHost: string): University | undefined {
  const key = idOrHost.trim().toLowerCase();
  return UNIVERSITIES.find((u) => u.id === key || u.host === key || u.aliases.includes(key));
}

const fail = (error: string): Result<never> => ({ ok: false, error });

/** Parse what a student pasted: webcal:// becomes https://, a missing scheme is added. */
function parseLink(raw: string): Result<URL> {
  const text = raw.trim().replace(/^webcals?:\/\//i, 'https://');
  if (!text) return fail('Paste your personal MyTimetable calendar link first.');
  if (text.length > 2048) return fail('That link is too long to be a MyTimetable calendar link.');
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return fail('That is not a valid link. Copy the full link from MyTimetable.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return fail('MyTimetable links start with https:// or webcal://.');
  if (url.username || url.password) return fail('Links with a username or password are not allowed.');
  if (url.port && url.port !== '443') return fail('MyTimetable links use the standard HTTPS port.');
  return { ok: true, value: url };
}

/** Turn a pasted link into the canonical HTTPS feed URL for the matching university. */
export function normalizeFeedUrl(raw: string, expectedId?: string): Result<{ url: string; university: University }> {
  const parsed = parseLink(raw);
  if (!parsed.ok) return parsed;
  const url = parsed.value;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const uni = findUniversity(host);
  if (!uni) return fail(`${host} is not a supported MyTimetable site. Supported: ${UNIVERSITIES.map((u) => u.name).join(', ')}.`);
  const chosen = expectedId ? findUniversity(expectedId) : undefined;
  if (chosen && chosen.id !== uni.id) {
    return fail(`This link belongs to ${uni.name}, but ${chosen.name} is selected. Pick the right university or paste the right link.`);
  }
  if (NON_FEED_PATHS.has(url.pathname.replace(/\/+$/, ''))) {
    return fail('That is the MyTimetable website, not your calendar link. In MyTimetable, log in, click "Connect calendar" (Agenda koppelen) and copy the link it shows.');
  }
  url.protocol = 'https:';
  url.hostname = uni.host;
  url.hash = '';
  return { ok: true, value: { url: url.toString(), university: uni } };
}
