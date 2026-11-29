import type { AgendaEvent } from '../../types';

export function timeToMinutes(hhmm: string): number;
export function minutesToTime(totalMinutes: number): string;
export function detectClashes(events: AgendaEvent[]): {
  clashingIds: string[];
  clashes: { date: string; eventA: AgendaEvent; eventB: AgendaEvent }[];
};
export function findFreeWindows(
  events: AgendaEvent[],
  date: string,
  dayStart?: number,
  dayEnd?: number,
  minMinutes?: number
): { date: string; startTime: string; endTime: string; durationMinutes: number }[];
