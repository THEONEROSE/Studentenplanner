import { CalendarPlus } from 'lucide-react';
import { toast } from 'sonner';
import { freeFrom } from '../core/planner.ts';
import { studyPlan } from '../core/study.ts';
import { addMinutes, toMinutes } from '../core/time.ts';
import type { Exam } from '../core/types.ts';
import type { ViewProps } from './ui.tsx';

/** What to revise today for one exam, how fast, and how. `compact` shows one tip (Home). */
export function StudyPlanCard({ exam, state, update, t, compact = false }: ViewProps & { exam: Exam; compact?: boolean }) {
  const now = new Date();
  const plan = studyPlan(exam, now);
  if (plan.phase === 'past') return null;
  const tips = t.study.tips[plan.phase];
  const shown = compact ? tips.slice(plan.daysLeft % tips.length, (plan.daysLeft % tips.length) + 1) : tips;

  const slot = freeFrom(state.events, now, now)[0];
  const book = () => {
    if (!slot) return;
    const minutes = Math.min(plan.minutes, toMinutes(slot.endTime) - toMinutes(slot.startTime));
    const title = t.study.blockTitle(exam.title, plan.today.join(', ')).slice(0, 160);
    update((s) => ({ ...s, events: [...s.events, {
      id: crypto.randomUUID(), title, date: slot.date, startTime: slot.startTime, endTime: addMinutes(slot.startTime, minutes),
      category: 'study', source: 'manual', courseId: exam.courseId,
    }] }));
    toast.success(t.study.planned(slot.startTime));
  };

  return (
    <div className="rounded-2xl p-3 tint-lavender">
      <p className="mb-1 flex flex-wrap items-center gap-2 text-sm font-bold">
        <span>{compact ? `${exam.title} · ${t.day.inDays(plan.daysLeft)}` : t.study.planTitle}</span>
        <span className="chip">{t.study.phase[plan.phase]}</span>
      </p>
      {exam.topics.length === 0 && <p className="text-sm">{t.study.noTopics}</p>}
      {exam.topics.length > 0 && plan.today.length === 0 && <p className="text-sm">{t.study.allDone}</p>}
      {plan.today.length > 0 && (
        <>
          <p className="font-semibold">{t.study.todayTopics(plan.today.join(', '))}</p>
          {!compact && <p className="text-sm">{t.study.pace(plan.perDay, plan.open.length)}</p>}
        </>
      )}
      <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm">{shown.map((tip) => <li key={tip}>{tip}</li>)}</ul>
      {plan.today.length > 0 && slot && (
        <button type="button" className="btn btn-quiet mt-2" onClick={book}><CalendarPlus size={15} /> {t.study.planIt(plan.minutes)}</button>
      )}
      {plan.today.length > 0 && !slot && <p className="mt-2 text-sm">{t.study.noSlot}</p>}
    </div>
  );
}
