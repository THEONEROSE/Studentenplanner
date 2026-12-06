import { msg, type Lang } from './i18n/index.ts';

const pad = (n: number): string => String(n).padStart(2, '0');

/** "HH:MM" to minutes since midnight. Callers pass validated times. */
export const toMinutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Minutes to "HH:MM", clamped to the same day (00:00 to 23:59). */
export function toTime(minutes: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.floor(minutes)));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export const addMinutes = (hhmm: string, minutes: number): string => toTime(toMinutes(hhmm) + minutes);

/** Local calendar date as YYYY-MM-DD. */
export const isoDate = (d: Date): string => `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const clockTime = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

export function daysUntil(date: string, now = new Date()): number {
  const ms = new Date(`${date}T00:00:00`).getTime() - new Date(`${isoDate(now)}T00:00:00`).getTime();
  return Math.round(ms / 86_400_000);
}

export function relativeDay(date: string, now = new Date(), lang: Lang = 'en'): string {
  const t = msg(lang);
  const diff = daysUntil(date, now);
  if (diff === 0) return t.day.today;
  if (diff === 1) return t.day.tomorrow;
  if (diff < 0) return t.day.late(-diff);
  return new Date(`${date}T00:00:00`).toLocaleDateString(t.locale, { weekday: 'short', day: 'numeric', month: 'short' });
}
