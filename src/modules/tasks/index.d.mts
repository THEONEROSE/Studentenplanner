import type { AgendaEvent, TaskItem } from '../../types';

export function scheduleTaskIntoNextFreeWindow(
  tasks: TaskItem[],
  events: AgendaEvent[],
  taskId: string,
  now?: Date
): { events: AgendaEvent[]; scheduled: AgendaEvent; alreadyScheduled: boolean };

export function mirrorDeadlinesToTasks(
  existingTasks: TaskItem[],
  events: AgendaEvent[]
): { tasks: TaskItem[]; addedCount: number };
