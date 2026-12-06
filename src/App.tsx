import { BookOpen, Calendar, CheckSquare, GraduationCap, Home, Link2, Moon, Sparkles, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import type { ApiKeys } from './core/ai.ts';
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

const STORE_KEY = 'salah-personal-hq-v1';
const KEYS_KEY = 'salah-hq-session-api-keys';
const AUTOSYNC_KEY = 'salah-hq-last-autosync-ms';
const AUTOSYNC_MS = 6 * 60 * 60 * 1000;

type Tab = 'home' | 'agenda' | 'tasks' | 'study' | 'courses' | 'ai' | 'sync';
const TABS: readonly { id: Tab; label: string; Icon: ComponentType<{ size: number }> }[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'agenda', label: 'Agenda', Icon: Calendar },
  { id: 'tasks', label: 'Tasks', Icon: CheckSquare },
  { id: 'study', label: 'Study', Icon: BookOpen },
  { id: 'courses', label: 'Courses', Icon: GraduationCap },
  { id: 'ai', label: 'AI Brief', Icon: Sparkles },
  { id: 'sync', label: 'Sync', Icon: Link2 },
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

export function App() {
  const [state, setState] = useState<State>(() => parseState(readJson(localStorage, STORE_KEY)));
  const [keys, setKeys] = useState<ApiKeys>(readKeys);
  const [tab, setTab] = useState<Tab>('home');
  const initialFeeds = useRef(state.feeds);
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
    if (Date.now() - Number(localStorage.getItem(AUTOSYNC_KEY) ?? 0) < AUTOSYNC_MS || initialFeeds.current.length === 0) return;
    localStorage.setItem(AUTOSYNC_KEY, String(Date.now()));
    for (const feed of initialFeeds.current) void fetchFeed(feed).then(setState, () => undefined);
  }, []);

  const now = new Date();
  const hour = now.getHours();
  const clearAll = () => {
    const snapshot = state;
    setState({ ...seedState(), userName: state.userName, theme: state.theme, ai: state.ai });
    toast('All local data cleared', { action: { label: 'Undo', onClick: () => { setState(snapshot); } }, duration: 8000 });
  };

  const renderTab = (): ReactNode => {
    const props = { state, update: setState };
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
          <p className="muted text-sm font-semibold">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="text-[26px] leading-tight font-extrabold tracking-tight sm:text-[32px]">
            {hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'},{' '}
            <input
              aria-label="Your name" value={state.userName} maxLength={40} size={Math.max(4, state.userName.length)}
              onChange={(e) => { const userName = e.target.value; setState((s) => ({ ...s, userName })); }}
              onBlur={() => { setState((s) => ({ ...s, userName: s.userName.trim() || 'Student' })); }}
              className="border-0 bg-transparent p-0 font-extrabold outline-none"
            />
          </h1>
        </div>
        <button
          type="button" className="btn btn-quiet shrink-0 max-sm:w-[38px] max-sm:px-0" aria-pressed={state.theme === 'dark'}
          onClick={() => { setState((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' })); }}
        >
          {state.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          <span className="max-sm:sr-only">{state.theme === 'dark' ? 'Light' : 'Dark'} mode</span>
        </button>
      </header>

      <nav aria-label="Sections" className="tabs mb-5" ref={navRef}>
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); }}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </nav>

      <main id="main-content">
        {renderTab()}
      </main>

      <footer className="muted mt-10 flex flex-wrap justify-between gap-3 border-t pt-4 text-sm" style={{ borderColor: 'var(--line)' }}>
        <span>Saved only in this browser. Back up from Sync.</span>
        <button type="button" className="font-semibold underline" onClick={clearAll}>Clear all data</button>
      </footer>
      <Toaster theme={state.theme} position="bottom-right" />
    </div>
  );
}
