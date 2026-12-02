import { AgendaEvent, Course, EventSource } from '../types';
import { formatISODate } from '../data/seed';
import { sanitizeHttpsUrl } from '../utils/security';
import { parseJsonSafe } from '../utils/http';
import { parseCanvasIcs } from '../modules/canvas/index.mjs';
import { normalizeFeedUrl, parseMyTimetableIcs } from '../modules/mytimetable/index.mjs';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

// ============================================================================
// 1. ICS / iCalendar Parser (PortaalvoorTalent, Eduarte, Outlook, Google ICS)
// ============================================================================

function parseIcsDateTime(rawVal: string): { date: string; time: string } | null {
  const val = rawVal.trim();
  // YYYYMMDD (all-day)
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
  if (dateOnly) {
    return {
      date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`,
      time: '09:00',
    };
  }
  // YYYYMMDDTHHMMSS(Z?)
  const dt = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(val);
  if (!dt) return null;

  const year = Number(dt[1]);
  const month = Number(dt[2]) - 1;
  const day = Number(dt[3]);
  const hour = Number(dt[4]);
  const min = Number(dt[5]);
  const isUtc = Boolean(dt[7]);

  const d = isUtc
    ? new Date(Date.UTC(year, month, day, hour, min))
    : new Date(year, month, day, hour, min);

  return {
    date: formatISODate(d),
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseIcsText(
  icsText: string,
  source: EventSource,
  defaultCategory: AgendaEvent['category'] = 'class'
): Omit<AgendaEvent, 'id'>[] {
  // Unfold RFC 5545 continuation lines
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const now = new Date();
  const minDate = new Date(now);
  minDate.setDate(minDate.getDate() - 1);
  const maxDate = new Date(now);
  maxDate.setDate(maxDate.getDate() + 14);
  const minIso = formatISODate(minDate);
  const maxIso = formatISODate(maxDate);

  const events: Omit<AgendaEvent, 'id'>[] = [];
  let inEvent = false;
  let current: Record<string, string> = {};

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
      const title = current.SUMMARY ? unescapeIcsText(current.SUMMARY) : '';

      if (start && title && start.date >= minIso && start.date <= maxIso) {
        const desc = current.DESCRIPTION ? unescapeIcsText(current.DESCRIPTION) : '';
        const loc = current.LOCATION ? unescapeIcsText(current.LOCATION) : '';
        const teamsMatch =
          /(https:\/\/teams\.microsoft\.com\/[^\s<>"]+)/i.exec(desc) ||
          /(https:\/\/teams\.microsoft\.com\/[^\s<>"]+)/i.exec(loc);

        const resolvedSource: EventSource = teamsMatch ? 'teams' : source;
        events.push({
          title,
          date: start.date,
          startTime: start.time,
          endTime: end?.time || start.time,
          category: defaultCategory,
          source: resolvedSource,
          externalId: current.UID || `${source}-${start.date}-${start.time}-${title}`,
          location: loc || (teamsMatch ? 'Microsoft Teams' : undefined),
          joinUrl: sanitizeHttpsUrl(teamsMatch?.[1]),
        });
      }
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const rawKey = line.slice(0, colonIdx).toUpperCase();
    const key = rawKey.split(';')[0];
    const value = line.slice(colonIdx + 1);
    current[key] = value;
  }

  return events;
}

async function fetchIcsRaw(icsUrl: string, label: string): Promise<string> {
  const proxyUrl = `/api/ics-proxy?url=${encodeURIComponent(icsUrl.trim())}`;
  const res = await fetch(proxyUrl);
  if (!res.ok) {
    let msg = `${label} sync failed (HTTP ${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error) msg = errJson.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) {
    throw new Error(`The URL did not return a valid ${label} iCalendar (.ics) feed.`);
  }
  return text;
}

export async function fetchAndParseIcs(
  icsUrl: string,
  source: EventSource,
  defaultCategory: AgendaEvent['category'] = 'class'
): Promise<Omit<AgendaEvent, 'id'>[]> {
  return parseIcsText(await fetchIcsRaw(icsUrl, 'Calendar'), source, defaultCategory);
}

export function parseCanvasIcsText(icsText: string): {
  events: Omit<AgendaEvent, 'id'>[];
  courses: Course[];
} {
  return parseCanvasIcs(icsText);
}

export async function fetchAndParseCanvasIcs(icsUrl: string): Promise<{
  events: Omit<AgendaEvent, 'id'>[];
  courses: Course[];
}> {
  return parseCanvasIcsText(await fetchIcsRaw(icsUrl, 'Canvas'));
}

/** MyTimetable (Dutch universities): validates the personal link, then fetches it via the ICS proxy. */
export async function fetchAndParseMyTimetable(
  rawUrl: string,
  universityId?: string
): Promise<{
  events: Omit<AgendaEvent, 'id'>[];
  feedUrl: string;
  universityId: string;
  universityName: string;
  skippedOutsideWindow: number;
}> {
  const { url, university } = normalizeFeedUrl(rawUrl, universityId || undefined);
  let raw: string;
  try {
    raw = await fetchIcsRaw(url, 'MyTimetable');
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/HTTP (400|401|403|404|410)\b/.test(msg)) {
      throw new Error(
        `${university.name} MyTimetable did not accept this link. It may be incomplete, or it was reset. Copy it again from "Connect calendar" in MyTimetable.`
      );
    }
    throw err;
  }
  const parsed = parseMyTimetableIcs(raw);
  return {
    events: parsed.events,
    feedUrl: url,
    universityId: university.id,
    universityName: university.name,
    skippedOutsideWindow: parsed.skippedOutsideWindow,
  };
}

export function parseMyTimetableIcsText(text: string): Omit<AgendaEvent, 'id'>[] {
  return parseMyTimetableIcs(text).events;
}

// ============================================================================
// 2. Google Calendar API (OAuth2 via Google Identity Services + REST API)
// ============================================================================

let gsiLoadPromise: Promise<void> | null = null;

function ensureGoogleGsiLoaded(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;
  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      gsiLoadPromise = null;
      reject(new Error('Could not load Google Identity Services. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });
  return gsiLoadPromise;
}

export async function requestGoogleCalendarToken(clientId: string): Promise<string> {
  await ensureGoogleGsiLoaded();
  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google Identity Services failed to initialize.'));
      return;
    }
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: 'https://www.googleapis.com/auth/calendar.readonly',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error || 'Google sign-in was cancelled.'));
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export async function fetchGoogleCalendarEvents(
  accessToken: string,
  calendarId = 'primary'
): Promise<Omit<AgendaEvent, 'id'>[]> {
  const now = new Date();
  const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const end = new Date(now);
  end.setDate(end.getDate() + 14);
  const timeMax = end.toISOString();

  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    calendarId || 'primary'
  )}/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(
    timeMax
  )}&singleEvents=true&orderBy=startTime`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await parseJsonSafe<{
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      hangoutLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  }>(res, 'Google Calendar');

  const items = Array.isArray(data.items) ? data.items : [];

  return items
    .filter((item) => item.summary && (item.start?.dateTime || item.start?.date))
    .map((item) => {
      const startDt = item.start?.dateTime ? new Date(item.start.dateTime) : null;
      const endDt = item.end?.dateTime ? new Date(item.end.dateTime) : null;
      const date = startDt ? formatISODate(startDt) : (item.start?.date ?? formatISODate(now));
      const startTime = startDt
        ? `${String(startDt.getHours()).padStart(2, '0')}:${String(startDt.getMinutes()).padStart(2, '0')}`
        : '09:00';
      const endTime = endDt
        ? `${String(endDt.getHours()).padStart(2, '0')}:${String(endDt.getMinutes()).padStart(2, '0')}`
        : startTime;

      return {
        title: item.summary ?? 'Untitled event',
        date,
        startTime,
        endTime,
        category: 'personal' as const,
        source: 'google' as const,
        externalId: `gcal-${item.id}`,
        location: item.location,
        joinUrl: sanitizeHttpsUrl(item.hangoutLink),
      };
    });
}

// ============================================================================
// 3. Microsoft Outlook & Teams (Microsoft Graph /me/calendarView)
// ============================================================================

export async function fetchMicrosoftGraphEvents(
  accessToken: string
): Promise<Omit<AgendaEvent, 'id'>[]> {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + 14);
  const end = endDate.toISOString();

  const url = `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(
    start
  )}&endDateTime=${encodeURIComponent(
    end
  )}&$select=id,subject,start,end,location,isOnlineMeeting,onlineMeeting&$orderby=start/dateTime&$top=50`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken.trim()}`,
      Prefer: `outlook.timezone="${Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Amsterdam'}"`,
    },
  });
  const data = await parseJsonSafe<{
    value?: Array<{
      id: string;
      subject?: string;
      start?: { dateTime?: string };
      end?: { dateTime?: string };
      location?: { displayName?: string };
      isOnlineMeeting?: boolean;
      onlineMeeting?: { joinUrl?: string };
    }>;
  }>(res, 'Microsoft Graph');

  const items = Array.isArray(data.value) ? data.value : [];
  const isoDateRe = /^\d{4}-\d{2}-\d{2}/;
  const isoTimeRe = /T(\d{2}:\d{2})/;

  return items
    .filter((i) => typeof i.subject === 'string' && typeof i.start?.dateTime === 'string' && isoDateRe.test(i.start.dateTime))
    .map((item) => {
      const s = item.start!.dateTime!;
      const e = item.end?.dateTime || s;
      const date = s.slice(0, 10);
      const startTime = isoTimeRe.exec(s)?.[1] || '09:00';
      const endTime = isoTimeRe.exec(e)?.[1] || startTime;
      const isTeams = Boolean(item.isOnlineMeeting || item.onlineMeeting?.joinUrl);

      return {
        title: item.subject!,
        date,
        startTime,
        endTime,
        category: isTeams ? ('class' as const) : ('personal' as const),
        source: isTeams ? ('teams' as const) : ('outlook' as const),
        externalId: `ms-${item.id}`,
        location: item.location?.displayName || (isTeams ? 'Microsoft Teams' : undefined),
        joinUrl: sanitizeHttpsUrl(item.onlineMeeting?.joinUrl),
      };
    });
}
