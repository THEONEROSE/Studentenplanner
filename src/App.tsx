import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  Download,
  GraduationCap,
  Home,
  Link2,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  AISettings,
  AgendaEvent,
  Course,
  DashboardState,
  EventSource,
  ExamItem,
  LookTheme,
  StudyNote,
  SyncSettings,
  TabId,
  TaskItem,
} from './types';
import { createSeedState, formatISODate } from './data/seed';
import { getLookMeta, getRandomOtherLook } from './data/looks';
import { getSelectedModelOption } from './services/ai';
import { getGreeting } from './utils/schedule';
import {
  createPortableBackup,
  createUuid,
  parsePortableBackup,
  validateDashboardCandidate,
} from './utils/security';
import { mirrorDeadlinesToTasks, scheduleTaskIntoNextFreeWindow } from './modules/tasks/index.mjs';
import { fetchAndParseCanvasIcs, fetchAndParseMyTimetable, fetchAndParseIcs } from './services/integrations';
import { HomeView } from './components/HomeView';
import { SettingsMenu } from './components/SettingsMenu';

const AgendaView = lazy(() =>
  import('./components/AgendaView').then((m) => ({ default: m.AgendaView }))
);
const StudyView = lazy(() =>
  import('./components/StudyView').then((m) => ({ default: m.StudyView }))
);
const CoursesView = lazy(() =>
  import('./components/CoursesView').then((m) => ({ default: m.CoursesView }))
);
const TasksView = lazy(() =>
  import('./components/TasksView').then((m) => ({ default: m.TasksView }))
);
const AIBriefView = lazy(() =>
  import('./components/AIBriefView').then((m) => ({ default: m.AIBriefView }))
);
const SyncView = lazy(() =>
  import('./components/SyncView').then((m) => ({ default: m.SyncView }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);

function ensureOptionalFontLoaded(family: 'serif' | 'hand') {
  const id = family === 'serif' ? 'font-cormorant' : 'font-caveat';
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href =
    family === 'serif'
      ? 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400;1,500&display=swap'
      : 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&display=swap';
  document.head.appendChild(link);
}

const STORAGE_KEY = 'salah-personal-hq-v1';
const SESSION_KEYS_STORAGE = 'salah-hq-session-api-keys';
const REDUCE_MOTION_KEY = 'studentplanner-reduce-motion';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TABS: {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  colorVar: string;
}[] = [
  { id: 'home', label: 'Home', icon: Home, colorVar: 'var(--tab-home)' },
  { id: 'agenda', label: 'Agenda', icon: Calendar, colorVar: 'var(--tab-agenda)' },
  { id: 'study', label: 'Study', icon: BookOpen, colorVar: 'var(--tab-study)' },
  { id: 'courses', label: 'Courses', icon: GraduationCap, colorVar: 'var(--tab-courses)' },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare, colorVar: 'var(--tab-tasks)' },
  { id: 'ai', label: 'AI Brief', icon: Sparkles, colorVar: 'var(--tab-ai)' },
  { id: 'sync', label: 'Sync', icon: Link2, colorVar: 'var(--tab-sync, var(--accent-primary))' },
];

const PRIMARY_TABS = TABS.filter((t) =>
  t.id === 'home' || t.id === 'agenda' || t.id === 'tasks' || t.id === 'study'
);
const UTILITY_TABS = TABS.filter((t) =>
  t.id === 'courses' || t.id === 'sync' || t.id === 'ai'
);

function loadState(): DashboardState {
  const seed = createSeedState();
  let sessionKeys: DashboardState['aiSettings']['apiKeys'] = {};
  try {
    const rawKeys = sessionStorage.getItem(SESSION_KEYS_STORAGE);
    if (rawKeys) sessionKeys = JSON.parse(rawKeys);
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown> | null;
      if (parsed && Array.isArray(parsed.courses) && Array.isArray(parsed.tasks)) {
        return validateDashboardCandidate(parsed, seed, sessionKeys);
      }
    }
  } catch {
    // ignore storage errors
  }
  return seed;
}

export function App() {
  const [state, setState] = useState<DashboardState>(() => loadState());
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.userName);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusTaskInputSignal, setFocusTaskInputSignal] = useState(0);
  const priorFocusRef = useRef<HTMLElement | null>(null);
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || '');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [refreshedAt, setRefreshedAt] = useState(() =>
    new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => {
    try {
      return localStorage.getItem(REDUCE_MOTION_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-motion', reduceMotion ? 'reduce' : 'full');
    try {
      localStorage.setItem(REDUCE_MOTION_KEY, reduceMotion ? '1' : '0');
    } catch {
      /* storage blocked: preference lasts for this tab only */
    }
  }, [reduceMotion]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    const prefetch = () => {
      void import('./components/AgendaView');
      void import('./components/TasksView');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch);
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const AUTO_SYNC_KEY = 'salah-hq-last-autosync-ms';
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
    const lastMs = Number(localStorage.getItem(AUTO_SYNC_KEY) || 0);
    if (Date.now() - lastMs < SIX_HOURS_MS) return;

    const canvasUrl = state.syncSettings.canvasIcsUrl.trim();
    const portaalUrl = state.syncSettings.portaalIcsUrl.trim();
    const mytimetableUrl = state.syncSettings.mytimetableIcsUrl.trim();
    if (!canvasUrl && !portaalUrl && !mytimetableUrl) return;

    localStorage.setItem(AUTO_SYNC_KEY, String(Date.now()));
    const stamp = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    if (canvasUrl) {
      fetchAndParseCanvasIcs(canvasUrl)
        .then(({ events, courses }) => {
          setState((s) => {
            const existingCodes = new Set(s.courses.map((c) => c.code.toLowerCase()));
            const existingIds = new Set(s.courses.map((c) => c.id));
            const nextCourses = [...s.courses];
            for (const c of courses) {
              const codeKey = c.code.toLowerCase();
              if (existingCodes.has(codeKey) || existingIds.has(c.id)) continue;
              existingCodes.add(codeKey);
              existingIds.add(c.id);
              nextCourses.push(c);
            }
            const kept = s.events.filter((ev) => ev.source !== 'canvas');
            const added = events.map((ev) => ({ ...ev, id: createUuid() }));
            const nextEvents = [...kept, ...added];
            const { tasks: nextTasks } = mirrorDeadlinesToTasks(s.tasks, nextEvents);
            return {
              ...s,
              courses: nextCourses,
              events: nextEvents,
              tasks: nextTasks,
              syncSettings: { ...s.syncSettings, canvasLastSync: stamp },
            };
          });
        })
        .catch(() => {
          // Silent background refresh failure; user can retry manually in Sync tab
        });
    }

    if (portaalUrl) {
      fetchAndParseIcs(portaalUrl, 'portaal', 'class')
        .then((events) => {
          setState((s) => {
            const kept = s.events.filter((ev) => ev.source !== 'portaal');
            const added = events.map((ev) => ({ ...ev, id: createUuid() }));
            return {
              ...s,
              events: [...kept, ...added],
              syncSettings: { ...s.syncSettings, portaalLastSync: stamp },
            };
          });
        })
        .catch(() => {
          // Silent background refresh failure
        });
    }
    if (mytimetableUrl) {
      fetchAndParseMyTimetable(mytimetableUrl, state.syncSettings.mytimetableUniversity)
        .then(({ events }) => {
          setState((s) => {
            const kept = s.events.filter((ev) => ev.source !== 'mytimetable');
            const added = events.map((ev) => ({ ...ev, id: createUuid() }));
            return {
              ...s,
              events: [...kept, ...added],
              syncSettings: { ...s.syncSettings, mytimetableLastSync: stamp },
            };
          });
        })
        .catch(() => {
          // Silent background refresh failure; user can retry manually in Sync tab
        });
    }
    // Run once on mount for saved feeds
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const lookMeta = getLookMeta(state.look);
    const effectiveDark = lookMeta.isDark || state.darkMode;
    document.documentElement.setAttribute('data-look', state.look);
    document.documentElement.setAttribute('data-mode', effectiveDark ? 'dark' : 'light');
    if (state.look === 'noir' || state.look === 'editorial' || state.look === 'seventies') {
      ensureOptionalFontLoaded('serif');
    } else if (state.look === 'notebook') {
      ensureOptionalFontLoaded('hand');
    }
    try {
      // Security: never persist secret API keys to localStorage (keep in sessionStorage only)
      const persistedState: DashboardState = {
        ...state,
        aiSettings: {
          ...state.aiSettings,
          apiKeys: {},
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));
      sessionStorage.setItem(SESSION_KEYS_STORAGE, JSON.stringify(state.aiSettings.apiKeys));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const greeting = getGreeting(now);
  const currentLook = getLookMeta(state.look);
  const isDarkActive = currentLook.isDark || state.darkMode;
  const activeModel = getSelectedModelOption(state.aiSettings.selectedModelOptionId);

  const openPalette = () => {
    if (document.activeElement instanceof HTMLElement) {
      priorFocusRef.current = document.activeElement;
    }
    setPaletteOpen(true);
  };

  const closePalette = (restoreFocus = true) => {
    setPaletteOpen(false);
    if (restoreFocus && priorFocusRef.current) {
      const target = priorFocusRef.current;
      priorFocusRef.current = null;
      window.requestAnimationFrame(() => target.focus());
    } else {
      priorFocusRef.current = null;
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((wasOpen) => {
          if (!wasOpen && document.activeElement instanceof HTMLElement) {
            priorFocusRef.current = document.activeElement;
          }
          return !wasOpen;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleDarkMode = () => {
    setState((s) => {
      const meta = getLookMeta(s.look);
      // If currently on an inherently dark look (Noir/Editorial/Arcade), switch to the iOS 27 light theme
      if (meta.isDark) {
        return { ...s, look: 'natural', darkMode: false };
      }
      return { ...s, darkMode: !s.darkMode };
    });
  };

  const handleSelectLook = (lookId: LookTheme) => {
    const meta = getLookMeta(lookId);
    setState((s) => ({
      ...s,
      look: lookId,
      darkMode: meta.isDark ? true : false,
    }));
  };

  const handleShuffleLook = () => {
    setState((s) => {
      const next = getRandomOtherLook(s.look);
      return { ...s, look: next, darkMode: getLookMeta(next).isDark };
    });
  };

  const handleExportBackup = () => {
    const json = createPortableBackup(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studentplanner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Portable backup exported (.json)');
  };

  const handleAddTaskShortcut = () => {
    setActiveTab('tasks');
    setFocusTaskInputSignal((n) => n + 1);
  };

  const handleToggleTaskById = (id: string) => {
    const target = state.tasks.find((t) => t.id === id);
    setState((s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
    if (target) {
      const toastId = `task-toggle-${id}`;
      if (!target.done) toast.success(`Completed "${target.title}"`, { id: toastId });
      else toast.info(`Reopened "${target.title}"`, { id: toastId });
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    setRefreshedAt(
      new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    );
    window.setTimeout(() => setIsRefreshing(false), 450);
  };

  const handleResetDemo = () => {
    const snapshot = state;
    const fresh = createSeedState();
    setState({
      ...fresh,
      look: state.look,
      darkMode: state.darkMode,
      userName: state.userName,
      aiSettings: state.aiSettings,
    });
    toast.info('All local data cleared', {
      id: 'clear-all-data',
      duration: 7000,
      action: {
        label: 'Undo',
        onClick: () => {
          setState(snapshot);
          toast.success('Restored previous data', { id: 'clear-all-data' });
        },
      },
    });
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (trimmed) {
      setState((s) => ({ ...s, userName: trimmed }));
    }
    setEditingName(false);
  };

  const isEditorialSerif =
    state.look === 'noir' || state.look === 'editorial' || state.look === 'seventies';
  const isNotebook = state.look === 'notebook';
  const isArcade = state.look === 'arcade';

  return (
    <div className="notebook-canvas min-h-dvh pb-24 md:pb-16">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:text-[13px] focus:font-bold"
        style={{
          backgroundColor: 'var(--accent-primary)',
          color: 'var(--accent-primary-ink)',
        }}
      >
        Skip to main content
      </a>
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-9">
        {/* TOP HEADER */}
        <header className="relative z-30 flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5">
          {/* Greeting renders instantly (no fade): it is the LCP element, and an opacity-0 start delays LCP */}
          <div>
            <p
              className="text-[12.5px] font-semibold"
              style={{ color: 'var(--ink-muted)' }}
            >
              {formattedDate}
            </p>

            {editingName ? (
              <form onSubmit={handleSaveName} className="mt-1 flex items-center gap-2">
                <span className="text-[28px] sm:text-[34px] font-extrabold tracking-[-0.03em]">
                  {greeting},
                </span>
                <input
                  type="text"
                  autoFocus
                  maxLength={40}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={handleSaveName}
                  className="text-[28px] sm:text-[34px] font-extrabold tracking-[-0.03em] w-44 border-b-2 bg-transparent outline-none"
                  style={{ borderColor: 'var(--focus-ring)' }}
                />
              </form>
            ) : (
              <h1 className="mt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(state.userName);
                    setEditingName(true);
                  }}
                  title="Click to edit your name"
                  className={
                    isEditorialSerif
                      ? 'font-editorial text-[36px] sm:text-[42px] font-medium tracking-[-0.02em] leading-tight text-left cursor-pointer'
                      : isNotebook
                      ? 'font-handwritten text-[40px] sm:text-[46px] font-bold leading-none text-left cursor-pointer'
                      : isArcade
                      ? 'font-arcade text-[28px] sm:text-[34px] font-bold tracking-[-0.02em] leading-tight text-left cursor-pointer'
                      : 'text-[30px] sm:text-[36px] font-extrabold tracking-[-0.03em] leading-tight text-left cursor-pointer'
                  }
                >
                  {greeting}, {state.userName}.
                </button>
              </h1>
            )}

            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: '#22a06b' }}
              />
              <span
                className="text-[12px] font-medium tabular-nums"
                style={{ color: 'var(--ink-muted)' }}
              >
                Refreshed today {refreshedAt} · {state.semesterLabel}
              </span>
            </div>
          </div>

          {/* Right Controls: Compact Utility Tabs (Courses, Sync, AI) + Dark Mode + Appearance Settings */}
          <div
            className="reveal header-controls flex flex-nowrap items-center gap-1.5 sm:flex-wrap sm:justify-end"
            style={{ '--i': 1 } as React.CSSProperties}
          >
            {installPrompt && (
              <button
                type="button"
                onClick={async () => {
                  await installPrompt.prompt();
                  await installPrompt.userChoice;
                  setInstallPrompt(null);
                }}
                className="pressable inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                <Download size={13} strokeWidth={2.25} />
                Install
              </button>
            )}

            {UTILITY_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  title={tab.id === 'ai' ? `${tab.label} · ${activeModel.label}` : tab.label}
                  className="pressable header-control shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] rounded-full text-[12px] font-bold border cursor-pointer"
                  style={{
                    backgroundColor: active ? tab.colorVar : 'var(--bg-card)',
                    borderColor: active ? 'transparent' : 'var(--border-hairline)',
                    color: active ? 'var(--tab-active-ink)' : 'var(--ink-secondary)',
                    boxShadow: active ? 'var(--shadow-pill)' : 'none',
                  }}
                >
                  <Icon size={13} strokeWidth={2} />
                  <span>{tab.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={openPalette}
              title={`Search commands (${isMac ? '⌘K' : 'Ctrl+K'})`}
              className="pressable header-control shrink-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] min-w-[38px] rounded-full text-[12px] font-semibold border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)',
              }}
            >
              <Search size={14} strokeWidth={2} aria-hidden="true" />
              <span className="sr-only">Search commands</span>
              <kbd className="hidden sm:inline text-[11px] font-semibold font-sans">
                {isMac ? '⌘K' : 'Ctrl+K'}
              </kbd>
            </button>

            <button
              type="button"
              onClick={handleToggleDarkMode}
              aria-pressed={isDarkActive}
              title={isDarkActive ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDarkActive ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="pressable header-control hidden sm:inline-flex items-center justify-center w-[38px] h-[38px] rounded-full border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              {isDarkActive ? <Sun size={14} strokeWidth={2} /> : <Moon size={14} strokeWidth={2} />}
            </button>

            <SettingsMenu
              userName={state.userName}
              currentLook={state.look}
              isDarkActive={isDarkActive}
              isRefreshing={isRefreshing}
              reduceMotion={reduceMotion}
              isMac={isMac}
              onRename={(name) => setState((s) => ({ ...s, userName: name }))}
              onSetDarkMode={(dark) => {
                if (dark !== isDarkActive) handleToggleDarkMode();
              }}
              onSelectLook={handleSelectLook}
              onShuffleLook={handleShuffleLook}
              onRefresh={handleRefresh}
              onExportBackup={handleExportBackup}
              onClearData={handleResetDemo}
              onToggleReduceMotion={() => setReduceMotion((v) => !v)}
            />
          </div>
        </header>

        {/* DESKTOP PRIMARY 4-TAB SEGMENTED NAVIGATION */}
        <nav
          aria-label="Primary dashboard areas"
          className="reveal hidden md:inline-flex items-center gap-1 apple-segmented-nav mb-6"
          style={{ '--i': 2 } as React.CSSProperties}
        >
          {PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`pressable shrink-0 inline-flex items-center gap-2 px-4 py-1.5 text-[13.5px] font-semibold cursor-pointer ${
                  isNotebook ? 'rounded-[10px]' : 'rounded-full'
                }`}
                style={{
                  backgroundColor: active ? tab.colorVar : 'transparent',
                  color: active ? 'var(--tab-active-ink)' : 'var(--ink-secondary)',
                  boxShadow: active ? 'var(--shadow-pill)' : 'none',
                }}
              >
                <Icon size={15} strokeWidth={2} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* ACTIVE TAB CONTENT */}
        <main id="main-content">
          <Suspense
            fallback={
              <div
                className="surface-card p-6 text-[13.5px] font-medium"
                style={{ color: 'var(--ink-muted)' }}
              >
                Loading view…
              </div>
            }
          >
            <div key={activeTab} className="tab-stage">
            {activeTab === 'home' && (
            <HomeView
              state={state}
              onNavigate={setActiveTab}
              onToggleTask={handleToggleTaskById}
              onAddLockInTask={(title) => {
                const safeTitle = title.slice(0, 140);
                setState((s) => ({
                  ...s,
                  tasks: [
                    {
                      id: createUuid(),
                      title: safeTitle,
                      dueDate: formatISODate(new Date()),
                      priority: 'high',
                      lockIn: true,
                      done: false,
                      score: 25,
                    },
                    ...s.tasks,
                  ],
                }));
                toast.success(`Task added: "${safeTitle}"`);
              }}
              onDeleteTask={(id) =>
                setState((s) => ({
                  ...s,
                  tasks: s.tasks.filter((t) => t.id !== id),
                }))
              }
              onScheduleTask={(taskId: string) =>
                setState((s) => {
                  try {
                    const { events: nextEvents } = scheduleTaskIntoNextFreeWindow(
                      s.tasks,
                      s.events,
                      taskId
                    );
                    return { ...s, events: nextEvents };
                  } catch {
                    return s;
                  }
                })
              }
              onQuickBlockSlot={(date: string, startTime: string, endTime: string) =>
                setState((s) => ({
                  ...s,
                  events: [
                    ...s.events,
                    {
                      id: createUuid(),
                      title: 'Protected Study Block',
                      date,
                      startTime,
                      endTime,
                      category: 'study',
                      source: 'manual',
                      location: 'Library / Desk',
                    },
                  ],
                }))
              }
              onCycleQuote={() =>
                setState((s) => ({ ...s, quoteIndex: s.quoteIndex + 1 }))
              }
            />
          )}

          {activeTab === 'agenda' && (
            <AgendaView
              state={state}
              onAddEvent={(ev: Omit<AgendaEvent, 'id'>) =>
                setState((s) => ({
                  ...s,
                  events: [...s.events, { ...ev, id: createUuid() }],
                }))
              }
              onDeleteEvent={(id) =>
                setState((s) => ({
                  ...s,
                  events: s.events.filter((e) => e.id !== id),
                }))
              }
              onClearAllEvents={() =>
                setState((s) => ({
                  ...s,
                  events: [],
                }))
              }
            />
          )}

          {activeTab === 'study' && (
            <StudyView
              state={state}
              onLogFocusMinutes={(minutes) =>
                setState((s) => ({
                  ...s,
                  focusMinutesToday: s.focusMinutesToday + minutes,
                }))
              }
              onToggleExamTopic={(examId, topicId) =>
                setState((s) => ({
                  ...s,
                  exams: s.exams.map((ex) =>
                    ex.id !== examId
                      ? ex
                      : {
                          ...ex,
                          topics: ex.topics.map((tp) =>
                            tp.id === topicId ? { ...tp, done: !tp.done } : tp
                          ),
                        }
                  ),
                }))
              }
              onAddExamTopic={(examId, label) =>
                setState((s) => ({
                  ...s,
                  exams: s.exams.map((ex) =>
                    ex.id !== examId
                      ? ex
                      : {
                          ...ex,
                          topics: [
                            ...ex.topics,
                            { id: createUuid(), label: label.slice(0, 120), done: false },
                          ],
                        }
                  ),
                }))
              }
              onAddExam={(exam: Omit<ExamItem, 'id'>) =>
                setState((s) => ({
                  ...s,
                  exams: [...s.exams, { ...exam, id: createUuid() }],
                }))
              }
              onDeleteExam={(id) =>
                setState((s) => ({
                  ...s,
                  exams: s.exams.filter((ex) => ex.id !== id),
                }))
              }
              onAddNote={(note: Omit<StudyNote, 'id' | 'updatedAt'>) =>
                setState((s) => ({
                  ...s,
                  notes: [
                    { ...note, id: createUuid(), updatedAt: 'Just now' },
                    ...s.notes,
                  ],
                }))
              }
              onDeleteNote={(id) =>
                setState((s) => ({
                  ...s,
                  notes: s.notes.filter((n) => n.id !== id),
                }))
              }
            />
          )}

          {activeTab === 'courses' && (
            <CoursesView
              state={state}
              onUpdateCourse={(id, patch) =>
                setState((s) => ({
                  ...s,
                  courses: s.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
                }))
              }
              onAddCourse={(course: Omit<Course, 'id'>) =>
                setState((s) => ({
                  ...s,
                  courses: [...s.courses, { ...course, id: createUuid() }],
                }))
              }
              onDeleteCourse={(id) =>
                setState((s) => ({
                  ...s,
                  courses: s.courses.filter((c) => c.id !== id),
                }))
              }
            />
          )}

          {activeTab === 'tasks' && (
            <TasksView
              state={state}
              focusAddInputSignal={focusTaskInputSignal}
              onToggleTask={handleToggleTaskById}
              onToggleLockIn={(id) =>
                setState((s) => ({
                  ...s,
                  tasks: s.tasks.map((t) =>
                    t.id === id ? { ...t, lockIn: !t.lockIn } : t
                  ),
                }))
              }
              onDeleteTask={(id) =>
                setState((s) => ({
                  ...s,
                  tasks: s.tasks.filter((t) => t.id !== id),
                }))
              }
              onAddTask={(task: Omit<TaskItem, 'id'>) => {
                setState((s) => ({
                  ...s,
                  tasks: [{ ...task, id: createUuid() }, ...s.tasks],
                }));
                toast.success(`Task added: "${task.title}"`);
              }}
              onScheduleTask={(taskId: string) =>
                setState((s) => {
                  try {
                    const { events: nextEvents } = scheduleTaskIntoNextFreeWindow(
                      s.tasks,
                      s.events,
                      taskId
                    );
                    return { ...s, events: nextEvents };
                  } catch {
                    return s;
                  }
                })
              }
            />
          )}

          {activeTab === 'ai' && (
            <AIBriefView
              state={state}
              onUpdateAISettings={(patch: Partial<AISettings>) =>
                setState((s) => ({
                  ...s,
                  aiSettings: {
                    ...s.aiSettings,
                    ...patch,
                    apiKeys: patch.apiKeys
                      ? { ...s.aiSettings.apiKeys, ...patch.apiKeys }
                      : s.aiSettings.apiKeys,
                  },
                }))
              }
              onAppendMessages={(userText, assistantText, modelLabel) => {
                const stamp = new Date().toLocaleTimeString('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                setState((s) => ({
                  ...s,
                  aiMessages: [
                    ...s.aiMessages,
                    {
                      id: createUuid(),
                      role: 'user',
                      content: userText,
                      timestamp: stamp,
                    },
                    {
                      id: createUuid(),
                      role: 'assistant',
                      content: assistantText,
                      modelLabel,
                      timestamp: stamp,
                    },
                  ],
                }));
              }}
              onClearChat={() => setState((s) => ({ ...s, aiMessages: [] }))}
            />
          )}

          {activeTab === 'sync' && (
            <SyncView
              state={state}
              onUpdateSyncSettings={(patch: Partial<SyncSettings>) =>
                setState((s) => ({
                  ...s,
                  syncSettings: { ...s.syncSettings, ...patch },
                }))
              }
              onImportBackup={(rawJson: string) => {
                const restored = parsePortableBackup(rawJson, createSeedState());
                setState({
                  ...restored,
                  aiSettings: {
                    ...restored.aiSettings,
                    apiKeys: state.aiSettings.apiKeys,
                  },
                });
              }}
              onExportBackup={handleExportBackup}
              onImportCourses={(incomingCourses: Course[]) => {
                if (incomingCourses.length === 0) return;
                setState((s) => {
                  const existingCodes = new Set(
                    s.courses.map((c) => c.code.toLowerCase())
                  );
                  const existingIds = new Set(s.courses.map((c) => c.id));
                  const toAdd = incomingCourses.filter(
                    (c) => !existingCodes.has(c.code.toLowerCase()) && !existingIds.has(c.id)
                  );
                  if (toAdd.length === 0) return s;
                  return { ...s, courses: [...s.courses, ...toAdd] };
                });
              }}
              onImportEvents={(incoming: Omit<AgendaEvent, 'id'>[], replaceSource?: EventSource) => {
                setState((s) => {
                  const kept = replaceSource
                    ? s.events.filter((ev) => {
                        if (replaceSource === 'outlook') {
                          return ev.source !== 'outlook' && ev.source !== 'teams';
                        }
                        return ev.source !== replaceSource;
                      })
                    : s.events;
                  const existingKeys = new Set(
                    kept.map((ev) => ev.externalId || `${ev.date}-${ev.startTime}-${ev.title}`)
                  );
                  const added: AgendaEvent[] = [];
                  for (const item of incoming) {
                    const key = item.externalId || `${item.date}-${item.startTime}-${item.title}`;
                    if (existingKeys.has(key)) continue;
                    existingKeys.add(key);
                    added.push({
                      ...item,
                      id: createUuid(),
                    });
                  }
                  const nextEvents = [...kept, ...added];
                  if (replaceSource === 'canvas') {
                    const { tasks: nextTasks } = mirrorDeadlinesToTasks(s.tasks, nextEvents);
                    return { ...s, events: nextEvents, tasks: nextTasks };
                  }
                  return { ...s, events: nextEvents };
                });
              }}
            />
          )}
            </div>
          </Suspense>
        </main>

        {/* SUBTLE FOOTER */}
        <footer
          className="mt-10 pt-5 border-t flex flex-wrap items-center justify-between gap-3 text-[12px]"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}
        >
          <span>Saved locally in your browser · Click your name in the header to personalize.</span>
          <button
            type="button"
            onClick={handleResetDemo}
            className="pressable pressable-link inline-flex items-center gap-1.5 font-semibold cursor-pointer"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <RotateCcw size={12} strokeWidth={2} />
            Clear all data
          </button>
        </footer>
      </div>

      {/* MOBILE STICKY BOTTOM TAB BAR (<768px) */}
      <nav
        aria-label="Mobile navigation"
        className="mobile-bottom-nav md:hidden fixed bottom-0 inset-x-0 z-40 px-2 pt-1.5"
      >
        <div className="grid grid-cols-4 gap-1 max-w-[480px] mx-auto">
          {PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className="pressable flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-[12px] cursor-pointer"
                style={{
                  backgroundColor: active ? tab.colorVar : 'transparent',
                  color: active ? 'var(--tab-active-ink)' : 'var(--ink-secondary)',
                }}
              >
                <Icon size={17} strokeWidth={active ? 2.25 : 1.9} />
                <span className="text-[11px] font-bold leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onClose={() => closePalette(true)}
            isDarkActive={isDarkActive}
            currentLook={state.look}
            onNavigate={(tab) => {
              priorFocusRef.current = null;
              setActiveTab(tab);
            }}
            onToggleDarkMode={handleToggleDarkMode}
            onSelectLook={handleSelectLook}
            onShuffleLook={handleShuffleLook}
            onAddTask={() => {
              priorFocusRef.current = null;
              handleAddTaskShortcut();
            }}
            onExportBackup={handleExportBackup}
          />
        </Suspense>
      )}

      <Toaster
        theme={isDarkActive ? 'dark' : 'light'}
        position="bottom-right"
        visibleToasts={2}
        mobileOffset={{ bottom: 88 }}
        toastOptions={{
          style: {
            background: 'var(--material-surface, var(--bg-card))',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            color: 'var(--ink-primary)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-card)',
            borderRadius: '14px',
          },
        }}
      />
    </div>
  );
}

export default App;
