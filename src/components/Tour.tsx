import { useEffect, useRef } from 'react';
import type { Messages } from '../core/i18n/index.ts';
import type { Tab } from './ui.tsx';

type Step = keyof Messages['tour']['steps'];

/** Each step opens a tab and outlines the spot (a `data-tour` section or the tab itself) it talks about. */
interface TourStep { step: Step; tab: Tab; target?: string }
const WELCOME: TourStep = { step: 'welcome', tab: 'home' };
const STEPS: readonly TourStep[] = [
  WELCOME,
  { step: 'name', tab: 'home', target: 'name' },
  { step: 'sync', tab: 'sync', target: 'mytimetable' },
  { step: 'home', tab: 'home', target: 'tab-home' },
  { step: 'agenda', tab: 'agenda', target: 'add-event' },
  { step: 'tasks', tab: 'tasks', target: 'new-task' },
  { step: 'study', tab: 'study', target: 'new-exam' },
  { step: 'courses', tab: 'courses', target: 'tab-courses' },
  { step: 'ai', tab: 'ai', target: 'tab-ai' },
  { step: 'backup', tab: 'sync', target: 'files' },
];

export function Tour({ t, index, setIndex, openTab, close }: {
  t: Messages; index: number; setIndex: (i: number) => void; openTab: (tab: Tab) => void; close: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const current = STEPS[Math.min(index, STEPS.length - 1)] ?? WELCOME;
  const [title, body] = t.tour.steps[current.step];
  const last = index >= STEPS.length - 1;

  useEffect(() => {
    openTab(current.tab);
    heading.current?.focus();
    // Outline the target once the tab has rendered.
    const timer = window.setTimeout(() => {
      const el = current.target ? document.querySelector(`[data-tour="${current.target}"]`) : null;
      el?.setAttribute('data-tour-active', '');
      el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 50);
    return () => {
      window.clearTimeout(timer);
      document.querySelector('[data-tour-active]')?.removeAttribute('data-tour-active');
    };
  }, [current, openTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); };
  }, [close]);

  return (
    <section role="dialog" aria-labelledby="tour-title" aria-describedby="tour-body" className="tour card">
      <p className="muted text-xs font-semibold">{t.tour.step(index + 1, STEPS.length)}</p>
      <h2 id="tour-title" ref={heading} tabIndex={-1} className="title mt-1 outline-none">{title}</h2>
      <p id="tour-body" className="mt-2 text-sm">{body}</p>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className="font-semibold underline text-sm" onClick={close}>{t.tour.skip}</button>
        <span className="flex gap-2">
          {index > 0 && <button type="button" className="btn btn-quiet" onClick={() => { setIndex(index - 1); }}>{t.tour.back}</button>}
          <button type="button" className="btn" onClick={() => { if (last) close(); else setIndex(index + 1); }}>{last ? t.tour.done : t.tour.next}</button>
        </span>
      </div>
    </section>
  );
}
