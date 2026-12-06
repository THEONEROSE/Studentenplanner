import { useState } from 'react';
import { toast } from 'sonner';
import { parseTask } from '../core/state.ts';
import { isoDate } from '../core/time.ts';
import { PRIORITIES, type Task } from '../core/types.ts';
import { TaskRow } from './HomeView.tsx';
import { Empty, Section, onForm, type ViewProps } from './ui.tsx';

const FILTERS = { open: (t: Task) => !t.done, 'locked in': (t: Task) => t.lockIn && !t.done, done: (t: Task) => t.done, all: () => true } as const;
type Filter = keyof typeof FILTERS;
const FILTER_NAMES: readonly Filter[] = ['open', 'locked in', 'done', 'all'];

export function TasksView({ state, update }: ViewProps) {
  const [filter, setFilter] = useState<Filter>('open');
  const [course, setCourse] = useState('');
  const tasks = state.tasks
    .filter((t) => FILTERS[filter](t) && (!course || t.courseId === course))
    .sort((a, b) => (a.done === b.done ? a.dueDate.localeCompare(b.dueDate) : a.done ? 1 : -1));

  const add = onForm((f) => {
    const task = parseTask({ ...f, lockIn: f.lockIn === 'on' });
    if (!task) return;
    update((s) => ({ ...s, tasks: [task, ...s.tasks] }));
    toast.success(`Added "${task.title}"`);
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Section
        title="Tasks"
        action={
          <div className="flex gap-2">
            <select aria-label="Show" className="input w-auto" value={filter} onChange={(e) => { setFilter(FILTER_NAMES.find((k) => k === e.target.value) ?? 'open'); }}>
              {FILTER_NAMES.map((k) => <option key={k}>{k}</option>)}
            </select>
            <select aria-label="Course" className="input w-auto" value={course} onChange={(e) => { setCourse(e.target.value); }}>
              <option value="">All courses</option>
              {state.courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
            </select>
          </div>
        }
      >
        <ul>{tasks.map((t) => <TaskRow key={t.id} task={t} events={state.events} update={update} />)}</ul>
        {tasks.length === 0 && <Empty>No tasks here.</Empty>}
      </Section>
      <Section title="New task">
        <form onSubmit={add} className="grid gap-3">
          <label className="label">Title<input name="title" required maxLength={140} className="input" /></label>
          <label className="label">Note<input name="subtitle" maxLength={200} className="input" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">Due<input name="dueDate" type="date" required defaultValue={isoDate(new Date())} className="input" /></label>
            <label className="label">Priority
              <select name="priority" defaultValue="medium" className="input">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
            </label>
          </div>
          <label className="label">Course
            <select name="courseId" className="input"><option value="">None</option>{state.courses.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}</select>
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="lockIn" /> Lock in (show on Home)</label>
          <button type="submit" className="btn">Add task</button>
        </form>
      </Section>
    </div>
  );
}
