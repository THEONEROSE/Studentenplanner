import { ExternalLink, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { detectClashes } from '../core/planner.ts';
import { parseEvent } from '../core/state.ts';
import { addDays, isoDate, relativeDay } from '../core/time.ts';
import { CATEGORIES } from '../core/types.ts';
import { Empty, Section, TINT, onForm, type ViewProps } from './ui.tsx';

export function AgendaView({ state, update, t, lang }: ViewProps) {
  const now = new Date();
  const days = Array.from({ length: 14 }, (_, i) => isoDate(addDays(now, i)));
  const { ids: clashing } = detectClashes(state.events);
  const course = (id?: string) => state.courses.find((c) => c.id === id);

  const add = onForm((f) => {
    const event = parseEvent({ ...f, source: 'manual' });
    if (event) update((s) => ({ ...s, events: [...s.events, event] }));
    else toast.error(t.agenda.invalid);
  });
  const clearAll = () => {
    const before = state.events;
    update((s) => ({ ...s, events: [] }));
    toast(t.agenda.removed(before.length), { action: { label: t.common.undo, onClick: () => { update((s) => ({ ...s, events: before })); } } });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Section title={t.agenda.next14} action={state.events.length > 0 && <button type="button" className="btn btn-quiet" onClick={clearAll}>{t.agenda.clearAll}</button>}>
        {days.map((d) => {
          const events = state.events.filter((e) => e.date === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
          return events.length > 0 && (
            <div key={d} className="mb-3">
              <h3 className="text-sm font-bold">{relativeDay(d, now, lang)}</h3>
              <ul>
                {events.map((e) => {
                  const c = course(e.courseId);
                  return (
                    <li key={e.id} className="row">
                      <span className="muted w-24 shrink-0 text-sm tabular-nums">{e.startTime}–{e.endTime}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{e.title}</p>
                        <p className="flex flex-wrap gap-1 text-sm">
                          {c && <span className={`chip ${TINT[c.color]}`}>{c.code}</span>}
                          {e.source !== 'manual' && <span className="chip">{t.feeds[e.source]}</span>}
                          {clashing.has(e.id) && <span className="chip tint-rose">{t.agenda.clash}</span>}
                          {e.location && <span className="muted">{e.location}</span>}
                        </p>
                      </div>
                      {e.joinUrl && <a className="icon-btn" href={e.joinUrl} target="_blank" rel="noreferrer" aria-label={t.agenda.join(e.title)}><ExternalLink size={16} /></a>}
                      <button type="button" className="icon-btn" aria-label={t.common.delete(e.title)} onClick={() => { update((s) => ({ ...s, events: s.events.filter((x) => x.id !== e.id) })); }}>
                        <Trash2 size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {!state.events.some((e) => days.includes(e.date)) && <Empty>{t.agenda.empty}</Empty>}
      </Section>
      <Section title={t.agenda.addEvent} tour="add-event">
        <form onSubmit={add} className="grid gap-3">
          <label className="label">{t.common.title}<input name="title" required maxLength={160} className="input" /></label>
          <div className="grid grid-cols-3 gap-3">
            <label className="label">{t.common.date}<input name="date" type="date" required defaultValue={isoDate(now)} className="input" /></label>
            <label className="label">{t.agenda.start}<input name="startTime" type="time" required defaultValue="09:00" className="input" /></label>
            <label className="label">{t.agenda.end}<input name="endTime" type="time" defaultValue="10:00" className="input" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">{t.agenda.type}<select name="category" defaultValue="class" className="input">{CATEGORIES.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}</select></label>
            <label className="label">{t.common.course}
              <select name="courseId" className="input"><option value="">{t.common.none}</option>{state.courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
            </label>
          </div>
          <label className="label">{t.agenda.location}<input name="location" maxLength={120} className="input" /></label>
          <button type="submit" className="btn">{t.agenda.addEvent}</button>
        </form>
      </Section>
    </div>
  );
}
