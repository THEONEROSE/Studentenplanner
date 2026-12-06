// Fetch a saved feed through the same-origin ICS proxy and parse it.
import { parseIcs } from './ics.ts';
import { findUniversity } from './mytimetable.ts';
import { applyImport } from './planner.ts';
import { msg, type Lang } from './i18n/index.ts';
import { clockTime } from './time.ts';
import type { Feed, State } from './types.ts';

/** Fetch through the proxy. Errors are explained from the HTTP status, in the student's language. */
export async function fetchFeed(feed: Feed, lang: Lang, now = new Date()): Promise<(s: State) => State> {
  const t = msg(lang);
  const res = await fetch(`/api/ics-proxy?url=${encodeURIComponent(feed.url)}`);
  const body = await res.text();
  if (!res.ok) {
    if (feed.kind === 'mytimetable' && [400, 401, 403, 404, 410].includes(res.status)) {
      throw new Error(t.errors.linkRejected(findUniversity(feed.university)?.name ?? t.errors.yourUni));
    }
    throw new Error(t.errors.proxy(res.status, t.feeds[feed.kind]));
  }
  const imported = parseIcs(body, feed.kind, now, lang);
  const synced = { ...feed, lastSync: clockTime(now) };
  return (s) => ({ ...applyImport(s, feed.kind, imported), feeds: [...s.feeds.filter((f) => f.kind !== feed.kind), synced] });
}
