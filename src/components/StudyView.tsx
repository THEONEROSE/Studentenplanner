import { Trash2 } from 'lucide-react';
import { daysUntil, isoDate } from '../core/time.ts';
import type { Exam } from '../core/types.ts';
import { Empty, Section, onForm, type ViewProps } from './ui.tsx';

export function StudyView({ state, update }: ViewProps) {
  const editExam = (id: string, fn: (x: Exam) => Exam | null) => {
    update((s) => ({ ...s, exams: s.exams.flatMap((x) => (x.id === id ? (fn(x) ?? []) : [x])) }));
  };
  const addExam = onForm((f) => {
    if (!f.title || !f.date) return;
    const exam: Exam = { id: crypto.randomUUID(), title: f.title, date: f.date, time: f.time || '09:00', room: f.room ?? '', courseId: f.courseId || undefined, topics: [] };
    update((s) => ({ ...s, exams: [...s.exams, exam] }));
  });
  const addNote = onForm((f) => {
    if (!f.title || !f.content) return;
    const note = { id: crypto.randomUUID(), title: f.title, content: f.content, updatedAt: isoDate(new Date()) };
    update((s) => ({ ...s, notes: [note, ...s.notes] }));
  });
  const exams = [...state.exams].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <div className="grid content-start gap-4">
        {exams.map((x) => {
          const left = daysUntil(x.date);
          const done = x.topics.filter((t) => t.done).length;
          return (
            <Section key={x.id} title={x.title} action={
              <button type="button" className="icon-btn" aria-label={`Delete ${x.title}`} onClick={() => { editExam(x.id, () => null); }}><Trash2 size={16} /></button>
            }>
              <p className="muted text-sm">
                {left >= 0 ? `In ${String(left)} day${left === 1 ? '' : 's'}` : 'Done'} · {x.date} {x.time}{x.room ? ` · ${x.room}` : ''} · {done}/{x.topics.length} topics
              </p>
              <ul className="my-2">
                {x.topics.map((t) => (
                  <li key={t.id} className="row">
                    <label className="flex flex-1 items-center gap-2">
                      <input type="checkbox" checked={t.done} onChange={() => { editExam(x.id, (e) => ({ ...e, topics: e.topics.map((p) => (p.id === t.id ? { ...p, done: !p.done } : p)) })); }} />
                      <span className={t.done ? 'muted line-through' : ''}>{t.label}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <form className="flex gap-2" onSubmit={onForm((f) => {
                if (f.label) editExam(x.id, (e) => ({ ...e, topics: [...e.topics, { id: crypto.randomUUID(), label: f.label?.slice(0, 120) ?? '', done: false }] }));
              })}>
                <input name="label" required placeholder="Add a revision topic" aria-label={`New topic for ${x.title}`} className="input" />
                <button type="submit" className="btn btn-quiet">Add</button>
              </form>
            </Section>
          );
        })}
        <Section title="New exam">
          <form onSubmit={addExam} className="grid gap-3 sm:grid-cols-2">
            <label className="label sm:col-span-2">Exam<input name="title" required maxLength={120} className="input" /></label>
            <label className="label">Date<input name="date" type="date" required className="input" /></label>
            <label className="label">Time<input name="time" type="time" defaultValue="09:00" className="input" /></label>
            <label className="label">Room<input name="room" maxLength={60} className="input" /></label>
            <label className="label">Course
              <select name="courseId" className="input"><option value="">None</option>{state.courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
            </label>
            <button type="submit" className="btn sm:col-span-2">Add exam</button>
          </form>
        </Section>
      </div>
      <Section title="Notes">
        <form onSubmit={addNote} className="mb-3 grid gap-2">
          <input name="title" required maxLength={100} placeholder="Title" aria-label="Note title" className="input" />
          <textarea name="content" required maxLength={2000} rows={3} placeholder="Write a note" aria-label="Note text" className="input" />
          <button type="submit" className="btn">Save note</button>
        </form>
        <ul>
          {state.notes.map((n) => (
            <li key={n.id} className="row items-start">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{n.title} <span className="muted text-sm font-normal">{n.updatedAt}</span></p>
                <p className="whitespace-pre-wrap text-sm">{n.content}</p>
              </div>
              <button type="button" className="icon-btn" aria-label={`Delete note ${n.title}`} onClick={() => { update((s) => ({ ...s, notes: s.notes.filter((x) => x.id !== n.id) })); }}><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
        {state.notes.length === 0 && <Empty>No notes yet.</Empty>}
      </Section>
    </div>
  );
}
