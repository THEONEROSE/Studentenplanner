// The one-line summary under the greeting: what is left today and the next exam.
import { nextExam } from './study.ts';
import { clockTime, daysUntil, isoDate } from './time.ts';
import type { State } from './types.ts';

export interface DayStatus {
  /** Agenda items still to come today. Deadlines are left out: they are already counted as tasks. */
  events: number;
  /** Open tasks due today or overdue. */
  tasks: number;
  exam?: { title: string; daysLeft: number } | undefined;
}

export function dayStatus(state: State, now = new Date()): DayStatus {
  const today = isoDate(now);
  const time = clockTime(now);
  const events = state.events.filter((e) => e.date === today && e.category !== 'deadline' && e.endTime > time).length;
  const tasks = state.tasks.filter((x) => !x.done && x.dueDate <= today).length;
  const exam = nextExam(state.exams, now);
  return { events, tasks, exam: exam && { title: exam.title, daysLeft: daysUntil(exam.date, now) } };
}
