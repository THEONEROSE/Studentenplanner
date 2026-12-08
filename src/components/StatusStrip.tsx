import { BookOpen, Calendar, CheckSquare } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Messages } from '../core/i18n/index.ts';
import { dayStatus } from '../core/status.ts';
import type { State } from '../core/types.ts';
import type { Tab } from './ui.tsx';

/** One line under the greeting: what is left today and the next exam. Each part opens its tab. */
export function StatusStrip({ state, t, openTab }: { state: State; t: Messages; openTab: (tab: Tab) => void }) {
  const { events, tasks, exam } = dayStatus(state);
  const items: { tab: Tab; icon: ReactNode; text: string; urgent?: boolean }[] = [];
  if (events > 0) items.push({ tab: 'agenda', icon: <Calendar size={14} />, text: t.status.events(events) });
  if (tasks > 0) items.push({ tab: 'tasks', icon: <CheckSquare size={14} />, text: t.status.tasks(tasks) });
  if (exam) items.push({ tab: 'study', icon: <BookOpen size={14} />, text: t.status.exam(exam.title, t.day.inDays(exam.daysLeft)), urgent: exam.daysLeft <= 7 });

  return (
    <div role="group" aria-label={t.status.label} data-tour="status" className="status-strip">
      {items.length === 0
        ? <span className="muted">{t.status.clear}</span>
        : items.map(({ tab, icon, text, urgent }) => (
          <button key={tab} type="button" className={urgent === true ? 'urgent' : undefined} onClick={() => { openTab(tab); }}>
            {icon}{text}
          </button>
        ))}
    </div>
  );
}
