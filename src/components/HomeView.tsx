import { CalendarPlus, Check, Clock, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { detectClashes, freeFrom, scheduleTask } from '../core/planner.ts';
import { parseTask } from '../core/state.ts';
import { addDays, clockTime, isoDate, relativeDay } from '../core/time.ts';
import type { Lang, Messages } from '../core/i18n/index.ts';
import { nextExam } from '../core/study.ts';
import type { AgendaEvent, State, Task } from '../core/types.ts';
import { StudyPlanCard } from './StudyPlanCard.tsx';
import { Empty, Section, onForm, smooth, type Update, type ViewProps } from './ui.tsx';

export function TaskRow({ task, events, update, t, lang }: { task: Task; events: readonly AgendaEvent[]; update: Update; t: Messages; lang: Lang }) {
  const set = (fn: (t: Task) => Task | null) => { smooth(() => { update((s) => ({ ...s, tasks: s.tasks.flatMap((t) => (t.id === task.id ? (fn(t) ?? []) : [t])) })); }); };
  const plan = () => {
    const slot = scheduleTask(events, task);
    if (!slot) {
      toast.error(t.task.noSlot);
      return;
    }
    toast.success(t.task.planned(relativeDay(slot.date, new Date(), lang), slot.startTime));
    if (!events.includes(slot)) update((s) => ({ ...s, events: [...s.events, slot] }));
  };
  return (
    <li className="row">
      <button type="button" className="icon-btn" aria-label={task.done ? t.task.reopen(task.title) : t.task.complete(task.title)} aria-pressed={task.done}
        onClick={() => { set((t) => ({ ...t, done: !t.done })); }} style={{ border: '1.5px solid var(--line)' }}>
        {task.done && <Check size={15} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${task.done ? 'muted line-through' : ''}`}>{task.title}</p>
        <p className="muted text-sm">{relativeDay(task.dueDate, new Date(), lang)}{task.subtitle ? ` · ${task.subtitle}` : ''}</p>
      </div>
      {task.priority === 'high' && <span className="chip tint-rose">{t.task.high}</span>}
      <button type="button" className="icon-btn" aria-label={t.task.plan(task.title)} onClick={plan}><CalendarPlus size={16} /></button>
      <button type="button" className="icon-btn" aria-label={t.common.delete(task.title)} onClick={() => { set(() => null); }}><Trash2 size={16} /></button>
    </li>
  );
}

const nextUp = (s: State, now: Date) =>
  s.events.filter((e) => e.date === isoDate(now) && e.endTime > clockTime(now)).sort((a, b) => a.startTime.localeCompare(b.startTime))[0];

export function HomeView({ state, update, t, lang, onOpenSync }: ViewProps & { onOpenSync: () => void }) {
  const now = new Date();
  const day = (d: string) => relativeDay(d, now, lang);
  const exam = nextExam(state.exams, now);
  const today = isoDate(now);
  const { clashes } = detectClashes(state.events.filter((e) => e.date >= today));
  const focus = state.tasks.filter((x) => !x.done && (x.lockIn || x.dueDate <= today)).slice(0, 5);
  const next = nextUp(state, now);
  const free = freeFrom(state.events, now, now);
  const days = Array.from({ length: 7 }, (_, i) => isoDate(addDays(now, i)));
  const empty = state.courses.length + state.events.length + state.tasks.length === 0;

  const block = (date: string, startTime: string, endTime: string) => {
    update((s) => ({ ...s, events: [...s.events, { id: crypto.randomUUID(), title: t.home.studyBlock, date, startTime, endTime, category: 'study', source: 'manual' }] }));
  };
  const addTask = onForm((f) => {
    const task = parseTask({ title: f.title, dueDate: today, priority: 'high', lockIn: true });
    if (task) update((s) => ({ ...s, tasks: [task, ...s.tasks] }));
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <div className="grid content-start gap-4">
        {empty && (
          <section className="card tint-sky">
            <h2 className="title">{t.home.startTitle}</h2>
            <p className="my-2 text-sm">{t.home.startBody}</p>
            <button type="button" className="btn" onClick={onOpenSync}>{t.home.connect}</button>
          </section>
        )}
        <Section title={t.home.today}>
          <p className="flex items-center gap-2"><Clock size={16} className="muted" />
            {next ? <span><b>{next.startTime}</b> {next.title}{next.location ? <span className="muted"> · {next.location}</span> : null}</span> : <span className="muted">{t.home.nothingLeft}</span>}
          </p>
          {clashes.slice(0, 3).map((c) => (
            <p key={`${c.a.id}-${c.b.id}`} className="chip tint-rose mt-2">{t.home.overlaps(day(c.date), c.a.title, c.b.title)}</p>
          ))}
        </Section>
        <Section title={t.home.focus}>
          <ul>{focus.map((x) => <TaskRow key={x.id} task={x} events={state.events} update={update} t={t} lang={lang} />)}</ul>
          {focus.length === 0 && <Empty>{t.home.noFocus}</Empty>}
          <form onSubmit={addTask} className="mt-2 flex gap-2">
            <input name="title" required maxLength={140} placeholder={t.home.addToday} aria-label={t.home.newToday} className="input" />
            <button type="submit" className="btn">{t.common.add}</button>
          </form>
        </Section>
      </div>
      <div className="grid content-start gap-4">
        {exam && (
          <Section title={t.study.planTitle}>
            <StudyPlanCard exam={exam} state={state} update={update} t={t} lang={lang} compact />
          </Section>
        )}
        <Section title={t.home.free}>
          {free.length === 0 && <Empty>{t.home.noFree}</Empty>}
          <ul>
            {free.map((w) => (
              <li key={w.startTime} className="row">
                <span className="flex-1">{w.startTime}–{w.endTime} <span className="muted">({t.common.min(w.minutes)})</span></span>
                <button type="button" className="btn btn-quiet" onClick={() => { block(w.date, w.startTime, w.endTime); }}>{t.home.block}</button>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={t.home.week}>
          {days.map((d) => {
            const events = state.events.filter((e) => e.date === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
            return events.length > 0 ? (
              <div key={d} className="row block">
                <p className="text-sm font-bold">{day(d)}</p>
                {events.map((e) => <p key={e.id} className="text-sm"><span className="muted tabular-nums">{e.startTime}</span> {e.title}</p>)}
              </div>
            ) : null;
          })}
          {!state.events.some((e) => days.includes(e.date)) && <Empty>{t.home.noWeek}</Empty>}
        </Section>
      </div>
    </div>
  );
}
