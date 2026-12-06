import { BookOpen, Calendar, CheckSquare, CircleHelp, GraduationCap, Home, Languages, Link2, Moon, Sparkles, Sun } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import type { ApiKeys } from './core/ai.ts';
import { msg } from './core/i18n/index.ts';
import { parseState, seedState } from './core/state.ts';
import { fetchFeed } from './core/sync.ts';
import type { State } from './core/types.ts';
import { AIBriefView } from './components/AIBriefView.tsx';
import { AgendaView } from './components/AgendaView.tsx';
import { CoursesView } from './components/CoursesView.tsx';
import { HomeView } from './components/HomeView.tsx';
import { StudyView } from './components/StudyView.tsx';
import { SyncView } from './components/SyncView.tsx';
import { TasksView } from './components/TasksView.tsx';
import { Tour } from './components/Tour.tsx';
import type { Tab } from './components/ui.tsx';

const STORE_KEY = 'salah-personal-hq-v1';
const KEYS_KEY = 'salah-hq-session-api-keys';
const AUTOSYNC_KEY = 'salah-hq-last-autosync-ms';
const AUTOSYNC_MS = 6 * 60 * 60 * 1000;
const TOUR_KEY = 'studentplanner-tour-done';

const TABS: readonly { id: Tab; Icon: ComponentType<{ size: number }> }[] = [
  { id: 'home', Icon: Home }, { id: 'agenda', Icon: Calendar }, { id: 'tasks', Icon: CheckSquare }, { id: 'study', Icon: BookOpen },
  { id: 'courses', Icon: GraduationCap }, { id: 'ai', Icon: Sparkles }, { id: 'sync', Icon: Link2 },
];

function readJson(storage: Storage, key: string): unknown {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function readKeys(): ApiKeys {
  const raw = readJson(sessionStorage, KEYS_KEY);
  const keys: ApiKeys = {};
  for (const p of ['gemini', 'anthropic', 'openai', 'openrouter'] as const) {
    const v: unknown = typeof raw === 'object' && raw !== null ? Reflect.get(raw, p) : undefined;
    if (typeof v === 'string') keys[p] = v;
  }
  return keys;
}

/** Saved state, or for a first visit the browser's language and the system's light/dark setting. */
function initialState(): State {
  const saved = readJson(localStorage, STORE_KEY);
  if (saved !== null) return parseState(saved);
  return {
    ...seedState(),
    lang: navigator.language.toLowerCase().startsWith('nl') ? 'nl' : 'en',
    theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  };
}

export function App() {
  const [state, setState] = useState<State>(initialState);
  const [tour, setTour] = useState<number | null>(() => (localStorage.getItem(TOUR_KEY) === null ? 0 : null));
  const closeTour = useCallback(() => {
    setTour(null);
    try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* shows again next visit */ }
  }, []);
  const t = msg(state.lang);
  const [keys, setKeys] = useState<ApiKeys>(readKeys);
  const [tab, setTab] = useState<Tab>('home');
  const initialFeeds = useRef({ feeds: state.feeds, lang: state.lang });
  const navRef = useRef<HTMLElement>(null);

  // On narrow screens the tab row scrolls; keep the selected tab in view.
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.lang = state.lang;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch { /* storage full or blocked: keep working in memory */ }
  }, [state]);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEYS_KEY, JSON.stringify(keys));
    } catch { /* keys then last for this page load only */ }
  }, [keys]);

  // Refresh saved feeds once on open, at most every 6 hours. Failures stay silent; Sync shows errors.
  useEffect(() => {
    const { feeds, lang } = initialFeeds.current;
    if (Date.now() - Number(localStorage.getItem(AUTOSYNC_KEY) ?? 0) < AUTOSYNC_MS || feeds.length === 0) return;
    localStorage.setItem(AUTOSYNC_KEY, String(Date.now()));
    for (const feed of feeds) void fetchFeed(feed, lang).then(setState, () => undefined);
  }, []);

  const now = new Date();
  const hour = now.getHours();
  const clearAll = () => {
    const snapshot = state;
    setState({ ...seedState(), userName: state.userName, theme: state.theme, lang: state.lang, ai: state.ai });
    toast(t.app.cleared, { action: { label: t.common.undo, onClick: () => { setState(snapshot); } }, duration: 8000 });
  };

  const renderTab = (): ReactNode => {
    const props = { state, update: setState, t };
    switch (tab) {
      case 'home': return <HomeView {...props} onOpenSync={() => { setTab('sync'); }} />;
      case 'agenda': return <AgendaView {...props} />;
      case 'tasks': return <TasksView {...props} />;
      case 'study': return <StudyView {...props} />;
      case 'courses': return <CoursesView {...props} />;
      case 'ai': return <AIBriefView {...props} keys={keys} setKeys={setKeys} />;
      case 'sync': return <SyncView {...props} />;
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="muted text-sm font-semibold">{now.toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="text-[26px] leading-tight font-extrabold tracking-tight sm:text-[32px]">
            {t.app.greeting(hour)},{' '}
            <input
              aria-label={t.app.yourName} value={state.userName} maxLength={40} size={Math.max(4, state.userName.length)}
              onChange={(e) => { const userName = e.target.value; setState((s) => ({ ...s, userName })); }}
              onBlur={() => { setState((s) => ({ ...s, userName: s.userName.trim() || t.app.defaultName })); }}
              className="border-0 bg-transparent p-0 font-extrabold outline-none"
            />
          </h1>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn btn-quiet max-sm:w-[38px] max-sm:px-0" onClick={() => { setTour(0); }} title={t.app.tourLabel}>
            <CircleHelp size={15} /><span className="max-sm:sr-only">{t.app.tour}</span>
          </button>
          <button type="button" className="btn btn-quiet max-sm:w-[38px] max-sm:px-0" title={t.app.languageLabel}
            onClick={() => { setState((s) => ({ ...s, lang: s.lang === 'nl' ? 'en' : 'nl' })); }}>
            <Languages size={15} /><span className="max-sm:sr-only" lang={state.lang === 'nl' ? 'en' : 'nl'}>{t.app.language}</span>
          </button>
          <button
            type="button" className="btn btn-quiet max-sm:w-[38px] max-sm:px-0" aria-pressed={state.theme === 'dark'}
            onClick={() => { setState((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' })); }}
          >
            {state.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            <span className="max-sm:sr-only">{state.theme === 'dark' ? t.app.lightMode : t.app.darkMode}</span>
          </button>
        </div>
      </header>

      <nav aria-label={t.app.sections} className="tabs mb-5" ref={navRef}>
        {TABS.map(({ id, Icon }) => (
          <button key={id} type="button" data-tour={`tab-${id}`} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); }}>
            <Icon size={15} /> {t.tabs[id]}
          </button>
        ))}
      </nav>

      <main id="main-content">
        {renderTab()}
      </main>

      <footer className="muted mt-10 flex flex-wrap justify-between gap-3 border-t pt-4 text-sm" style={{ borderColor: 'var(--line)' }}>
        <span>{t.app.savedLocally}</span>
        <button type="button" className="font-semibold underline" onClick={clearAll}>{t.app.clearAll}</button>
      </footer>
      {tour !== null && <Tour t={t} index={tour} setIndex={setTour} openTab={setTab} close={closeTour} />}
      <Toaster theme={state.theme} position="bottom-right" />
    </div>
  );
}
