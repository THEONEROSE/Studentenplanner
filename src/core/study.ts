// Turns an exam's open topics into a concrete plan for today.
import { daysUntil } from './time.ts';
import type { Exam } from './types.ts';

export type StudyPhase = 'learn' | 'practice' | 'final' | 'examDay' | 'past';

export interface StudyPlan {
  phase: StudyPhase;
  daysLeft: number;
  open: string[];
  /** Topics per day needed to finish one day before the exam. */
  perDay: number;
  today: string[];
  /** Suggested length of today's block: 40 minutes per topic, 40 to 120. */
  minutes: number;
}

export function phaseOf(daysLeft: number): StudyPhase {
  if (daysLeft < 0) return 'past';
  if (daysLeft === 0) return 'examDay';
  if (daysLeft <= 2) return 'final';
  if (daysLeft <= 7) return 'practice';
  return 'learn';
}

/** Spread open topics over the days before the exam and keep the last day for review. */
export function studyPlan(exam: Exam, now = new Date()): StudyPlan {
  const daysLeft = daysUntil(exam.date, now);
  const phase = phaseOf(daysLeft);
  const open = exam.topics.filter((t) => !t.done).map((t) => t.label);
  const perDay = open.length === 0 ? 0 : Math.ceil(open.length / Math.max(1, daysLeft - 1));
  const today = phase === 'past' ? [] : open.slice(0, perDay);
  return { phase, daysLeft, open, perDay, today, minutes: Math.min(120, Math.max(40, today.length * 40)) };
}

/** The next exam that has not happened yet. */
export const nextExam = (exams: readonly Exam[], now = new Date()): Exam | undefined =>
  exams.filter((x) => daysUntil(x.date, now) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
