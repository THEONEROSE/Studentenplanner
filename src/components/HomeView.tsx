import { CalendarPlus, Check, Clock, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { detectClashes, freeFrom, scheduleTask } from '../core/planner.ts';
import { parseTask } from '../core/state.ts';
import { addDays, clockTime, isoDate, relativeDay } from '../core/time.ts';
import type { AgendaEvent, State, Task } from '../core/types.ts';
import { Empty, Section, onForm, type Update, type ViewProps } from './ui.tsx';

export function TaskRow({ task, events, update }: { task: Task; events: readonly AgendaEvent[]; update: Update }) {
  const set = (fn: (t: Task) => Task | null) => { update((s) => ({ ...s, tasks: s.tasks.flatMap((t) => (t.id === task.id ? (fn(t) ?? []) : [t])) })); };
  const plan = () => {
    const slot = scheduleTask(events, task);
    if (!slot) {
      toast.error('No free hour today or tomorrow.');
      return;
    }
    toast.success(`Planned for ${relativeDay(slot.date)} at ${slot.startTime}`);
    if (!events.includes(slot)) update((s) => ({ ...s, events: [...s.events, slot] }));
  };
  return (
    <li className="row">
      <button type="button" className="icon-btn" aria-label={task.done ? `Reopen ${task.title}` : `Complete ${task.title}`} aria-pressed={task.done}
        onClick={() => { set((t) => ({ ...t, done: !t.done })); }} style={{ border: '1.5px solid var(--line)' }}>
        {task.done && <Check size={15} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${task.done ? 'muted line-through' : ''}`}>{task.title}</p>
        <p className="muted text-sm">{relativeDay(task.dueDate)}{task.subtitle ? ` · ${task.subtitle}` : ''}</p>
      </div>
      {task.priority === 'high' && <span className="chip tint-rose">High</span>}
      <button type="button" className="icon-btn" aria-label={`Plan ${task.title} in the next free hour`} onClick={plan}><CalendarPlus size={16} /></button>
      <button type="button" className="icon-btn" aria-label={`Delete ${task.title}`} onClick={() => { set(() => null); }}><Trash2 size={16} /></button>
    </li>
  );
}

const nextUp = (s: State, now: Date) =>
  s.events.filter((e) => e.date === isoDate(now) && e.endTime > clockTime(now)).sort((a, b) => a.startTime.localeCompare(b.startTime))[0];

export function HomeView({ state, update, onOpenSync }: ViewProps & { onOpenSync: () => void }) {
  const now = new Date();
  const today = isoDate(now);
  const { clashes } = detectClashes(state.events.filter((e) => e.date >= today));
  const focus = state.tasks.filter((t) => !t.done && (t.lockIn || t.dueDate <= today)).slice(0, 5);
  const next = nextUp(state, now);
  const free = freeFrom(state.events, now, now);
  const days = Array.from({ length: 7 }, (_, i) => isoDate(addDays(now, i)));
  const empty = state.courses.length + state.events.length + state.tasks.length === 0;

  const block = (date: string, startTime: string, endTime: string) => {
    update((s) => ({ ...s, events: [...s.events, { id: crypto.randomUUID(), title: 'Study block', date, startTime, endTime, category: 'study', source: 'manual' }] }));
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
            <h2 className="title">Start by connecting your timetable</h2>
            <p className="my-2 text-sm">MyTimetable, Canvas, your school rooster, Google or Outlook: paste the calendar link once and it refreshes itself.</p>
            <button type="button" className="btn" onClick={onOpenSync}>Connect a calendar</button>
          </section>
        )}
        <Section title="Today">
          <p className="flex items-center gap-2"><Clock size={16} className="muted" />
            {next ? <span><b>{next.startTime}</b> {next.title}{next.location ? <span className="muted"> · {next.location}</span> : null}</span> : <span className="muted">Nothing else on the agenda today.</span>}
          </p>
          {clashes.slice(0, 3).map((c) => (
            <p key={`${c.a.id}-${c.b.id}`} className="chip tint-rose mt-2">{relativeDay(c.date)}: {c.a.title} overlaps {c.b.title}</p>
          ))}
        </Section>
        <Section title="Focus">
          <ul>{focus.map((t) => <TaskRow key={t.id} task={t} events={state.events} update={update} />)}</ul>
          {focus.length === 0 && <Empty>No locked-in or overdue tasks.</Empty>}
          <form onSubmit={addTask} className="mt-2 flex gap-2">
            <input name="title" required maxLength={140} placeholder="Add a task for today" aria-label="New task for today" className="input" />
            <button type="submit" className="btn">Add</button>
          </form>
        </Section>
      </div>
      <div className="grid content-start gap-4">
        <Section title="Free today">
          {free.length === 0 && <Empty>No free hour left today.</Empty>}
          <ul>
            {free.map((w) => (
              <li key={w.startTime} className="row">
                <span className="flex-1">{w.startTime}–{w.endTime} <span className="muted">({w.minutes} min)</span></span>
                <button type="button" className="btn btn-quiet" onClick={() => { block(w.date, w.startTime, w.endTime); }}>Block</button>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Next 7 days">
          {days.map((d) => {
            const events = state.events.filter((e) => e.date === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
            return events.length > 0 ? (
              <div key={d} className="row block">
                <p className="text-sm font-bold">{relativeDay(d)}</p>
                {events.map((e) => <p key={e.id} className="text-sm"><span className="muted tabular-nums">{e.startTime}</span> {e.title}</p>)}
              </div>
            ) : null;
          })}
          {!state.events.some((e) => days.includes(e.date)) && <Empty>Nothing planned this week.</Empty>}
        </Section>
      </div>
    </div>
  );
}
