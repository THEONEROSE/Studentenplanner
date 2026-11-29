import type { AgendaEvent, Course } from '../../types';

export function parseCanvasIcs(
  icsText: string,
  now?: Date
): { events: Omit<AgendaEvent, 'id'>[]; courses: Course[] };
