import type { AgendaEvent } from '../../types';

export interface MyTimetableUniversity {
  id: string;
  name: string;
  host: string;
  aliases: string[];
}

export const UNIVERSITIES: MyTimetableUniversity[];
export const MYTIMETABLE_HOSTS: string[];
export function findUniversity(idOrHost: string): MyTimetableUniversity | null;
export function normalizeFeedUrl(
  raw: string,
  expectedUniversityId?: string
): { url: string; university: { id: string; name: string; host: string } };
export function parseMyTimetableIcs(
  icsText: string,
  now?: Date
): { events: Omit<AgendaEvent, 'id'>[]; skippedOutsideWindow: number; window: { from: string; to: string } };
