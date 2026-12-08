import { BookOpen, Calendar, CheckSquare, CircleHelp, GraduationCap, Home, Languages, Link2, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import type { ApiKeys } from './core/ai.ts';
import { msg, type Lang } from './core/i18n/index.ts';
import { parseState, seedState } from './core/state.ts';
import { fetchFeed } from './core/sync.ts';
import { DARK_THEMES, type State, type Theme } from './core/types.ts';
import { AIBriefView } from './components/AIBriefView.tsx';
import { AgendaView } from './components/AgendaView.tsx';
import { CoursesView } from './components/CoursesView.tsx';
import { HomeView } from './components/HomeView.tsx';
import { StudyView } from './components/StudyView.tsx';
import { SyncView } from './components/SyncView.tsx';
import { TasksView } from './components/TasksView.tsx';
import { Tour } from './components/Tour.tsx';
import { StatusStrip } from './components/StatusStrip.tsx';
import { ThemePicker } from './components/ThemePicker.tsx';
import { smooth, type Tab } from './components/ui.tsx';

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

/** The site you are on sets the language: /nl/ is Dutch, /en/ is English (see the <html lang> in each page). */
const LANG: Lang = document.documentElement.lang === 'nl' ? 'nl' : 'en';
const OTHER: Lang = LANG === 'nl' ? 'en' : 'nl';

/** Saved state, or for a first visit the system's light/dark setting. */
function initialState(): State {
  const saved = readJson(localStorage, STORE_KEY);
  if (saved !== null) return parseState(saved);
  return {
    ...seedState(),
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
  const t = msg(LANG);
  const [keys, setKeys] = useState<ApiKeys>(readKeys);
  const [tab, setTab] = useState<Tab>('home');
  const openTab = useCallback((id: Tab) => { smooth(() => { setTab(id); }); }, []);
  const setTheme = (theme: Theme) => { smooth(() => { setState((s) => ({ ...s, theme })); }); };
  const initialFeeds = useRef(state.feeds);

  // Remember this site so "/" sends the student back here next time (read by functions/index.ts).
  useEffect(() => { document.cookie = `lang=${LANG}; path=/; max-age=31536000; samesite=lax`; }, []);
  const navRef = useRef<HTMLElement>(null);

  // On narrow screens the tab row scrolls; keep the selected tab in view.
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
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
    const feeds = initialFeeds.current;
    if (Date.now() - Number(localStorage.getItem(AUTOSYNC_KEY) ?? 0) < AUTOSYNC_MS || feeds.length === 0) return;
    localStorage.setItem(AUTOSYNC_KEY, String(Date.now()));
    for (const feed of feeds) void fetchFeed(feed, LANG).then(setState, () => undefined);
  }, []);

  const now = new Date();
  const hour = now.getHours();
  const clearAll = () => {
    const snapshot = state;
    setState({ ...seedState(), userName: state.userName, theme: state.theme, ai: state.ai });
    toast(t.app.cleared, { action: { label: t.common.undo, onClick: () => { setState(snapshot); } }, duration: 8000 });
  };

  const renderTab = (): ReactNode => {
    const props = { state, update: setState, t, lang: LANG };
    switch (tab) {
      case 'home': return <HomeView {...props} onOpenSync={() => { openTab('sync'); }} />;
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
      <header className="mb-4">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="muted text-sm font-semibold">{now.toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h1 data-tour="name" className="text-[26px] leading-tight font-extrabold tracking-tight sm:text-[32px]">
              {t.app.greeting(hour)},{' '}
              <input
                aria-label={t.app.yourName} value={state.userName} maxLength={40} size={Math.max(4, state.userName.length)}
                onChange={(e) => { const userName = e.target.value; setState((s) => ({ ...s, userName })); }}
                onBlur={() => { setState((s) => ({ ...s, userName: s.userName.trim() || t.app.defaultName })); }}
                className="name-input"
              />
            </h1>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" className="btn btn-quiet max-sm:w-[38px] max-sm:px-0" onClick={() => { setTour(0); }} title={t.app.tourLabel}>
              <CircleHelp size={15} /><span className="max-sm:sr-only">{t.app.tour}</span>
            </button>
            <a className="btn btn-quiet max-sm:w-[38px] max-sm:px-0" href={`/${OTHER}/`} hrefLang={OTHER} title={t.app.languageLabel}>
              <Languages size={15} /><span className="max-sm:sr-only" lang={OTHER}>{t.app.language}</span>
            </a>
            <ThemePicker theme={state.theme} setTheme={setTheme} t={t} />
          </div>
        </div>
        <StatusStrip state={state} t={t} openTab={openTab} />
      </header>

      <nav aria-label={t.app.sections} className="tabs mb-5" ref={navRef}>
        {TABS.map(({ id, Icon }) => (
          <button key={id} type="button" data-tour={`tab-${id}`} aria-current={tab === id ? 'page' : undefined} onClick={() => { openTab(id); }}>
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
      {tour !== null && <Tour t={t} index={tour} setIndex={setTour} openTab={openTab} close={closeTour} />}
      <Toaster theme={DARK_THEMES.has(state.theme) ? 'dark' : 'light'} position="bottom-right" />
    </div>
  );
}
