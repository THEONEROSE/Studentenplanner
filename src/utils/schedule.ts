import { AgendaEvent, CourseColor } from '../types';
import { formatISODate } from '../data/seed';
import {
  timeToMinutes as modTimeToMinutes,
  minutesToTime as modMinutesToTime,
  detectClashes as modDetectClashes,
  findFreeWindows as modFindFreeWindows,
} from '../modules/agenda/index.mjs';

export const timeToMinutes: (hhmm: string) => number = modTimeToMinutes;
export const minutesToTime: (totalMinutes: number) => string = modMinutesToTime;

export interface ClashInfo {
  date: string;
  eventA: AgendaEvent;
  eventB: AgendaEvent;
}

export function detectClashes(events: AgendaEvent[]): {
  clashingIds: Set<string>;
  clashes: ClashInfo[];
} {
  const res = modDetectClashes(events);
  return { clashingIds: new Set(res.clashingIds), clashes: res.clashes };
}

export interface FreeWindow {
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

export function findFreeWindows(
  events: AgendaEvent[],
  date: string,
  dayStart = 9 * 60,
  dayEnd = 20 * 60,
  minMinutes = 75
): FreeWindow[] {
  return modFindFreeWindows(events, date, dayStart, dayEnd, minMinutes);
}

export function daysUntil(isoDate: string, now = new Date()): number {
  const todayStr = formatISODate(now);
  const a = new Date(`${todayStr}T00:00:00`).getTime();
  const b = new Date(`${isoDate}T00:00:00`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function formatRelativeDay(isoDate: string, now = new Date()): string {
  const diff = daysUntil(isoDate, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tmrw';
  if (diff === -1) return 'Yesterday';
  if (diff < -1) return `${Math.abs(diff)}d late`;
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function getNext7Days(now = new Date()) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    return {
      iso: formatISODate(d),
      dayNum: d.getDate(),
      weekdayShort: d.toLocaleDateString('en-GB', { weekday: 'short' }),
      label: i === 0 ? 'Today' : i === 1 ? 'Tmrw' : d.toLocaleDateString('en-GB', { weekday: 'short' }),
      fullLabel: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
    };
  });
}

export function getGreeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Morning';
  if (h < 18) return 'Afternoon';
  return 'Evening';
}

export const COURSE_TINT: Record<
  CourseColor,
  { bg: string; ink: string; dot: string; border: string }
> = {
  indigo: { bg: 'var(--tint-sky-bg)', ink: 'var(--tint-sky-ink)', dot: '#4c5ee8', border: 'var(--tint-sky-border)' },
  violet: { bg: 'var(--tint-lavender-bg)', ink: 'var(--tint-lavender-ink)', dot: '#7b4ce2', border: 'var(--tint-lavender-border)' },
  emerald: { bg: 'var(--tint-mint-bg)', ink: 'var(--tint-mint-ink)', dot: '#1b8a5a', border: 'var(--tint-mint-border)' },
  amber: { bg: 'var(--tint-amber-bg)', ink: 'var(--tint-amber-ink)', dot: '#c9881d', border: 'var(--tint-amber-border)' },
  rose: { bg: 'var(--tint-rose-bg)', ink: 'var(--tint-rose-ink)', dot: '#d24d4d', border: 'var(--tint-rose-border)' },
  sky: { bg: 'var(--tint-sky-bg)', ink: 'var(--tint-sky-ink)', dot: '#2570be', border: 'var(--tint-sky-border)' },
};
