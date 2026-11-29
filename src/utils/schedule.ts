import { AgendaEvent, CourseColor } from '../types';
import { formatISODate } from '../data/seed';

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface ClashInfo {
  date: string;
  eventA: AgendaEvent;
  eventB: AgendaEvent;
}

export function detectClashes(events: AgendaEvent[]): {
  clashingIds: Set<string>;
  clashes: ClashInfo[];
} {
  const clashingIds = new Set<string>();
  const clashes: ClashInfo[] = [];
  const byDate = new Map<string, AgendaEvent[]>();

  for (const ev of events) {
    const list = byDate.get(ev.date) ?? [];
    list.push(ev);
    byDate.set(ev.date, list);
  }

  for (const [date, list] of byDate.entries()) {
    const sorted = [...list].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
    );
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        if (timeToMinutes(b.startTime) < timeToMinutes(a.endTime)) {
          clashingIds.add(a.id);
          clashingIds.add(b.id);
          clashes.push({ date, eventA: a, eventB: b });
        }
      }
    }
  }

  return { clashingIds, clashes };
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
  const dayEvents = events
    .filter((e) => e.date === date)
    .map((e) => ({
      start: Math.max(dayStart, timeToMinutes(e.startTime)),
      end: Math.min(dayEnd, timeToMinutes(e.endTime)),
    }))
    .filter((e) => e.end > e.start)
    .sort((a, b) => a.start - b.start);

  const merged: { start: number; end: number }[] = [];
  for (const ev of dayEvents) {
    const prev = merged[merged.length - 1];
    if (prev && ev.start <= prev.end) {
      prev.end = Math.max(prev.end, ev.end);
    } else {
      merged.push({ ...ev });
    }
  }

  const windows: FreeWindow[] = [];
  let cursor = dayStart;
  for (const block of merged) {
    if (block.start - cursor >= minMinutes) {
      windows.push({
        date,
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(block.start),
        durationMinutes: block.start - cursor,
      });
    }
    cursor = Math.max(cursor, block.end);
  }
  if (dayEnd - cursor >= minMinutes) {
    windows.push({
      date,
      startTime: minutesToTime(cursor),
      endTime: minutesToTime(dayEnd),
      durationMinutes: dayEnd - cursor,
    });
  }
  return windows;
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
  indigo: {
    bg: 'var(--tint-sky-bg)',
    ink: 'var(--tint-sky-ink)',
    dot: '#4c5ee8',
    border: 'var(--tint-sky-border)',
  },
  violet: {
    bg: 'var(--tint-lavender-bg)',
    ink: 'var(--tint-lavender-ink)',
    dot: '#7b4ce2',
    border: 'var(--tint-lavender-border)',
  },
  emerald: {
    bg: 'var(--tint-mint-bg)',
    ink: 'var(--tint-mint-ink)',
    dot: '#1b8a5a',
    border: 'var(--tint-mint-border)',
  },
  amber: {
    bg: 'var(--tint-amber-bg)',
    ink: 'var(--tint-amber-ink)',
    dot: '#c9881d',
    border: 'var(--tint-amber-border)',
  },
  rose: {
    bg: 'var(--tint-rose-bg)',
    ink: 'var(--tint-rose-ink)',
    dot: '#d24d4d',
    border: 'var(--tint-rose-border)',
  },
  sky: {
    bg: 'var(--tint-sky-bg)',
    ink: 'var(--tint-sky-ink)',
    dot: '#2570be',
    border: 'var(--tint-sky-border)',
  },
};
