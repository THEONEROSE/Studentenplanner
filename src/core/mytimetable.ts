// MyTimetable (Semestry/Eveoh) at Dutch universities. Students copy a personal, auto-updating
// iCal link from "Connect calendar" (Agenda koppelen): https://<host>/ical?...&token=<code>.
import { msg, type Lang, type Messages } from './i18n/index.ts';
import type { Result } from './types.ts';

export interface University { id: string; name: string; nameNl: string; host: string; aliases: readonly string[] }

export const uniName = (u: University, lang: Lang): string => (lang === 'nl' ? u.nameNl : u.name);

// Verified 2026-12-02: each host serves MyTimetable. Aliases 301-redirect to `host` with path and
// query intact; the ICS proxy refuses redirects, so aliases are rewritten before fetching.
export const UNIVERSITIES: readonly University[] = [
  { id: 'eur', name: 'Erasmus University Rotterdam', nameNl: 'Erasmus Universiteit Rotterdam', host: 'timetables.eur.nl', aliases: [] },
  { id: 'hhs', name: 'The Hague University of Applied Sciences (HHs)', nameNl: 'De Haagse Hogeschool (HHs)', host: 'mytimetable.hhs.nl', aliases: [] },
  { id: 'hva', name: 'Amsterdam University of Applied Sciences (HvA)', nameNl: 'Hogeschool van Amsterdam (HvA)', host: 'rooster.hva.nl', aliases: ['mytimetable.hva.nl'] },
  { id: 'leiden', name: 'Leiden University', nameNl: 'Universiteit Leiden', host: 'rooster.universiteitleiden.nl', aliases: [] },
  { id: 'ru', name: 'Radboud University', nameNl: 'Radboud Universiteit', host: 'persoonlijkrooster.ru.nl', aliases: ['rooster.ru.nl'] },
  { id: 'tudelft', name: 'TU Delft', nameNl: 'TU Delft', host: 'mytimetable.tudelft.nl', aliases: [] },
  { id: 'umcu', name: 'UMC Utrecht', nameNl: 'UMC Utrecht', host: 'mytimetable.umcutrecht.nl', aliases: [] },
  { id: 'uu', name: 'Utrecht University', nameNl: 'Universiteit Utrecht', host: 'mytimetable.uu.nl', aliases: [] },
  { id: 'uva', name: 'University of Amsterdam (UvA)', nameNl: 'Universiteit van Amsterdam (UvA)', host: 'rooster.uva.nl', aliases: ['mytimetable.uva.nl'] },
  { id: 'vu', name: 'Vrije Universiteit Amsterdam (VU)', nameNl: 'Vrije Universiteit Amsterdam (VU)', host: 'rooster.vu.nl', aliases: [] },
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
function parseLink(raw: string, t: Messages['errors']): Result<URL> {
  const text = raw.trim().replace(/^webcals?:\/\//i, 'https://');
  if (!text) return fail(t.linkEmpty);
  if (text.length > 2048) return fail(t.linkLong);
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return fail(t.linkInvalid);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return fail(t.linkScheme);
  if (url.username || url.password) return fail(t.linkCredentials);
  if (url.port && url.port !== '443') return fail(t.linkPort);
  return { ok: true, value: url };
}

/** Turn a pasted link into the canonical HTTPS feed URL for the matching university. */
export function normalizeFeedUrl(raw: string, expectedId?: string, lang: Lang = 'en'): Result<{ url: string; university: University }> {
  const t = msg(lang).errors;
  const parsed = parseLink(raw, t);
  if (!parsed.ok) return parsed;
  const url = parsed.value;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const uni = findUniversity(host);
  if (!uni) return fail(t.linkUnsupported(host, UNIVERSITIES.map((u) => uniName(u, lang)).join(', ')));
  const chosen = expectedId ? findUniversity(expectedId) : undefined;
  if (chosen && chosen.id !== uni.id) {
    return fail(t.linkWrongUni(uniName(uni, lang), uniName(chosen, lang)));
  }
  if (NON_FEED_PATHS.has(url.pathname.replace(/\/+$/, ''))) {
    return fail(t.linkWebsite);
  }
  url.protocol = 'https:';
  url.hostname = uni.host;
  url.hash = '';
  return { ok: true, value: { url: url.toString(), university: uni } };
}
