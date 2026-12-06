import { ExternalLink, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { detectClashes } from '../core/planner.ts';
import { parseEvent } from '../core/state.ts';
import { FEED_LABELS } from '../core/sync.ts';
import { addDays, isoDate, relativeDay } from '../core/time.ts';
import { CATEGORIES } from '../core/types.ts';
import { Empty, Section, TINT, onForm, type ViewProps } from './ui.tsx';

export function AgendaView({ state, update }: ViewProps) {
  const now = new Date();
  const days = Array.from({ length: 14 }, (_, i) => isoDate(addDays(now, i)));
  const { ids: clashing } = detectClashes(state.events);
  const course = (id?: string) => state.courses.find((c) => c.id === id);

  const add = onForm((f) => {
    const event = parseEvent({ ...f, source: 'manual' });
    if (event) update((s) => ({ ...s, events: [...s.events, event] }));
    else toast.error('An event needs a title, date and start time.');
  });
  const clearAll = () => {
    const before = state.events;
    update((s) => ({ ...s, events: [] }));
    toast(`Removed ${String(before.length)} events`, { action: { label: 'Undo', onClick: () => { update((s) => ({ ...s, events: before })); } } });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Section title="Next 14 days" action={state.events.length > 0 && <button type="button" className="btn btn-quiet" onClick={clearAll}>Clear all</button>}>
        {days.map((d) => {
          const events = state.events.filter((e) => e.date === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
          return events.length > 0 && (
            <div key={d} className="mb-3">
              <h3 className="text-sm font-bold">{relativeDay(d)}</h3>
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
                          {e.source !== 'manual' && <span className="chip">{FEED_LABELS[e.source]}</span>}
                          {clashing.has(e.id) && <span className="chip tint-rose">Clash</span>}
                          {e.location && <span className="muted">{e.location}</span>}
                        </p>
                      </div>
                      {e.joinUrl && <a className="icon-btn" href={e.joinUrl} target="_blank" rel="noreferrer" aria-label={`Join ${e.title} online`}><ExternalLink size={16} /></a>}
                      <button type="button" className="icon-btn" aria-label={`Delete ${e.title}`} onClick={() => { update((s) => ({ ...s, events: s.events.filter((x) => x.id !== e.id) })); }}>
                        <Trash2 size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {!state.events.some((e) => days.includes(e.date)) && <Empty>Nothing in the next two weeks. Add an event or connect a calendar in Sync.</Empty>}
      </Section>
      <Section title="Add event">
        <form onSubmit={add} className="grid gap-3">
          <label className="label">Title<input name="title" required maxLength={160} className="input" /></label>
          <div className="grid grid-cols-3 gap-3">
            <label className="label">Date<input name="date" type="date" required defaultValue={isoDate(now)} className="input" /></label>
            <label className="label">Start<input name="startTime" type="time" required defaultValue="09:00" className="input" /></label>
            <label className="label">End<input name="endTime" type="time" defaultValue="10:00" className="input" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">Type<select name="category" defaultValue="class" className="input">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="label">Course
              <select name="courseId" className="input"><option value="">None</option>{state.courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
            </label>
          </div>
          <label className="label">Location<input name="location" maxLength={120} className="input" /></label>
          <button type="submit" className="btn">Add event</button>
        </form>
      </Section>
    </div>
  );
}
