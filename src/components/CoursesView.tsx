import { Minus, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { LIMITS, parseCourse } from '../core/state.ts';
import { COLORS, type Course } from '../core/types.ts';
import { Empty, Section, TINT, onForm, type ViewProps } from './ui.tsx';

function Stepper({ label, value, onStep, t }: { label: string; value: string; onStep: (delta: number) => void; t: ViewProps['t'] }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="muted">{label}</span>
      <span className="flex items-center gap-1">
        <button type="button" className="icon-btn" aria-label={t.courses.lower(label)} onClick={() => { onStep(-1); }}><Minus size={14} /></button>
        <b className="w-14 text-center tabular-nums">{value}</b>
        <button type="button" className="icon-btn" aria-label={t.courses.raise(label)} onClick={() => { onStep(1); }}><Plus size={14} /></button>
      </span>
    </div>
  );
}

export function CoursesView({ state, update, t }: ViewProps) {
  const credits = state.courses.reduce((n, c) => n + c.credits, 0);
  const average = credits > 0 ? state.courses.reduce((n, c) => n + c.currentGrade * c.credits, 0) / credits : 0;
  const edit = (id: string, fn: (c: Course) => Partial<Course>) => {
    update((s) => ({ ...s, courses: s.courses.map((c) => (c.id === id ? { ...c, ...fn(c) } : c)) }));
  };
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  const add = onForm((f) => {
    const course = parseCourse({ ...f, code: f.code?.toUpperCase(), credits: Number(f.credits) });
    if (!course) return;
    if (state.courses.some((c) => c.code === course.code) || state.courses.length >= LIMITS.courses) {
      toast.error(t.courses.cantAdd(course.code));
      return;
    }
    update((s) => ({ ...s, courses: [...s.courses, course] }));
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Section title={t.courses.header(credits, credits > 0 ? `${average.toFixed(1)}%` : '–')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {state.courses.map((c) => (
            <article key={c.id} className="rounded-2xl border p-3" style={{ borderColor: 'var(--line)' }}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <span className={`chip ${TINT[c.color]}`}>{c.code}</span>
                  <h3 className="mt-1 font-bold">{c.name}</h3>
                </div>
                <button type="button" className="icon-btn" aria-label={t.common.delete(c.code)} onClick={() => { update((s) => ({ ...s, courses: s.courses.filter((x) => x.id !== c.id) })); }}>
                  <Trash2 size={16} />
                </button>
              </div>
              <Stepper t={t} label={t.courses.grade} value={`${String(c.currentGrade)}%`} onStep={(d) => { edit(c.id, (x) => ({ currentGrade: clamp(x.currentGrade + d, 0, 100) })); }} />
              <Stepper t={t} label={t.courses.topicsDone} value={`${String(c.completedTopics)}/${String(c.totalTopics)}`} onStep={(d) => { edit(c.id, (x) => ({ completedTopics: clamp(x.completedTopics + d, 0, x.totalTopics) })); }} />
            </article>
          ))}
        </div>
        {state.courses.length === 0 && <Empty>{t.courses.empty}</Empty>}
      </Section>
      <Section title={t.courses.newCourse}>
        <form onSubmit={add} className="grid gap-3">
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <label className="label">{t.courses.code}<input name="code" required maxLength={20} className="input" /></label>
            <label className="label">{t.courses.name}<input name="name" required maxLength={100} className="input" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">{t.courses.credits}<input name="credits" type="number" min={1} max={60} defaultValue={5} className="input" /></label>
            <label className="label">{t.courses.colour}<select name="color" className="input">{COLORS.map((c) => <option key={c} value={c}>{t.colors[c]}</option>)}</select></label>
          </div>
          <button type="submit" className="btn">{t.courses.addCourse}</button>
        </form>
      </Section>
    </div>
  );
}
