import type { ReactNode, SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Lang, Messages } from '../core/i18n/index.ts';
import type { CourseColor, State } from '../core/types.ts';

export type Tab = 'home' | 'agenda' | 'tasks' | 'study' | 'courses' | 'ai' | 'sync';

export type Update = (fn: (s: State) => State) => void;
export interface ViewProps { state: State; update: Update; t: Messages; lang: Lang }

export const TINT: Record<CourseColor, string> = {
  indigo: 'tint-sky', sky: 'tint-sky', violet: 'tint-lavender', emerald: 'tint-mint', amber: 'tint-amber', rose: 'tint-rose',
};

/** Run a discrete UI change (tab switch, theme, ticking off a task) as a view transition so it animates
 *  instead of snapping. Instant where the browser lacks the API or the user asks for reduced motion. */
export function smooth(change: () => void): void {
  if (!('startViewTransition' in document) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  document.startViewTransition(() => { flushSync(change); });
}

/** Uncontrolled form submit: hands over every text field, then clears the form. */
export function onForm(handle: (fields: Record<string, string>) => void) {
  return (e: SyntheticEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const fields: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((v, k) => { if (typeof v === 'string') fields[k] = v; });
    handle(fields);
    e.currentTarget.reset();
  };
}

export function Section({ title, action, tour, children }: { title: string; action?: ReactNode; tour?: string; children: ReactNode }) {
  return (
    <section className="card" data-tour={tour}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="muted py-2 text-sm">{children}</p>;
