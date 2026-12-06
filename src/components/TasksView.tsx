import { useState } from 'react';
import { toast } from 'sonner';
import { parseTask } from '../core/state.ts';
import { isoDate } from '../core/time.ts';
import { PRIORITIES, type Task } from '../core/types.ts';
import { TaskRow } from './HomeView.tsx';
import { Empty, Section, onForm, type ViewProps } from './ui.tsx';

const FILTERS = { open: (t: Task) => !t.done, locked: (t: Task) => t.lockIn && !t.done, done: (t: Task) => t.done, all: () => true } as const;
type Filter = keyof typeof FILTERS;
const FILTER_NAMES: readonly Filter[] = ['open', 'locked', 'done', 'all'];

export function TasksView({ state, update, t }: ViewProps) {
  const [filter, setFilter] = useState<Filter>('open');
  const [course, setCourse] = useState('');
  const tasks = state.tasks
    .filter((x) => FILTERS[filter](x) && (!course || x.courseId === course))
    .sort((a, b) => (a.done === b.done ? a.dueDate.localeCompare(b.dueDate) : a.done ? 1 : -1));

  const add = onForm((f) => {
    const task = parseTask({ ...f, lockIn: f.lockIn === 'on' });
    if (!task) return;
    update((s) => ({ ...s, tasks: [task, ...s.tasks] }));
    toast.success(t.task.added(task.title));
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Section
        title={t.task.tasks}
        action={
          <div className="flex gap-2">
            <select aria-label={t.task.show} className="input w-auto" value={filter} onChange={(e) => { setFilter(FILTER_NAMES.find((k) => k === e.target.value) ?? 'open'); }}>
              {FILTER_NAMES.map((k) => <option key={k} value={k}>{t.task.filters[k]}</option>)}
            </select>
            <select aria-label={t.common.course} className="input w-auto" value={course} onChange={(e) => { setCourse(e.target.value); }}>
              <option value="">{t.task.allCourses}</option>
              {state.courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
            </select>
          </div>
        }
      >
        <ul>{tasks.map((x) => <TaskRow key={x.id} task={x} events={state.events} update={update} t={t} lang={state.lang} />)}</ul>
        {tasks.length === 0 && <Empty>{t.task.empty}</Empty>}
      </Section>
      <Section title={t.task.newTask} tour="new-task">
        <form onSubmit={add} className="grid gap-3">
          <label className="label">{t.common.title}<input name="title" required maxLength={140} className="input" /></label>
          <label className="label">{t.task.note}<input name="subtitle" maxLength={200} className="input" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">{t.task.due}<input name="dueDate" type="date" required defaultValue={isoDate(new Date())} className="input" /></label>
            <label className="label">{t.task.priority}
              <select name="priority" defaultValue="medium" className="input">{PRIORITIES.map((p) => <option key={p} value={p}>{t.priorities[p]}</option>)}</select>
            </label>
          </div>
          <label className="label">{t.common.course}
            <select name="courseId" className="input"><option value="">{t.common.none}</option>{state.courses.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}</select>
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="lockIn" /> {t.task.lockIn}</label>
          <button type="submit" className="btn">{t.task.addTask}</button>
        </form>
      </Section>
    </div>
  );
}
