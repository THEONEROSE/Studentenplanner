// Fetch a saved feed through the same-origin ICS proxy and parse it.
import { parseIcs } from './ics.ts';
import { findUniversity } from './mytimetable.ts';
import { applyImport } from './planner.ts';
import { isObj } from './state.ts';
import { clockTime } from './time.ts';
import type { Feed, State } from './types.ts';

export const FEED_LABELS: Record<Feed['kind'], string> = {
  mytimetable: 'MyTimetable', canvas: 'Canvas', portaal: 'School rooster', google: 'Google Calendar', outlook: 'Outlook',
};

function proxyError(body: string): string {
  try {
    const v: unknown = JSON.parse(body);
    return isObj(v) && typeof v.error === 'string' ? v.error : '';
  } catch {
    return '';
  }
}

export async function fetchFeed(feed: Feed, now = new Date()): Promise<(s: State) => State> {
  const res = await fetch(`/api/ics-proxy?url=${encodeURIComponent(feed.url)}`);
  const body = await res.text();
  if (!res.ok) {
    if (feed.kind === 'mytimetable' && [400, 401, 403, 404, 410].includes(res.status)) {
      const name = findUniversity(feed.university)?.name ?? 'Your university';
      throw new Error(`${name} MyTimetable did not accept this link. It may be incomplete, or it was reset. Copy it again from "Connect calendar" in MyTimetable.`);
    }
    throw new Error(proxyError(body) || `${FEED_LABELS[feed.kind]} sync failed (HTTP ${String(res.status)}).`);
  }
  const imported = parseIcs(body, feed.kind, now);
  const synced = { ...feed, lastSync: clockTime(now) };
  return (s) => ({ ...applyImport(s, feed.kind, imported), feeds: [...s.feeds.filter((f) => f.kind !== feed.kind), synced] });
}
