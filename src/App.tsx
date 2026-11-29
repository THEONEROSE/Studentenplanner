import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  GraduationCap,
  Home,
  Link2,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Shuffle,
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
import { LOOK_CATALOG, getLookMeta, getRandomOtherLook } from './data/looks';
import { getSelectedModelOption } from './services/ai';
import { getGreeting } from './utils/schedule';
import { createUuid, parsePortableBackup, validateDashboardCandidate } from './utils/security';
import { HomeView } from './components/HomeView';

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
  const [lookMenuOpen, setLookMenuOpen] = useState(false);
  const lookMenuRef = useRef<HTMLDivElement>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [refreshedAt, setRefreshedAt] = useState(() =>
    new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  );
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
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

  useEffect(() => {
    if (!lookMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (lookMenuRef.current && !lookMenuRef.current.contains(e.target as Node)) {
        setLookMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLookMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lookMenuOpen]);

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

  const handleToggleDarkMode = () => {
    setState((s) => {
      const meta = getLookMeta(s.look);
      // If currently on an inherently dark look (Noir/Editorial/Arcade), switch to Natural light
      if (meta.isDark) {
        return { ...s, look: 'natural', darkMode: false };
      }
      return { ...s, darkMode: !s.darkMode };
    });
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    setRefreshedAt(
      new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    );
    window.setTimeout(() => setIsRefreshing(false), 450);
  };

  const handleResetDemo = () => {
    const fresh = createSeedState();
    setState({
      ...fresh,
      look: state.look,
      userName: state.userName,
      aiSettings: state.aiSettings,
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
    <div className="notebook-canvas min-h-dvh pb-16">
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
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5">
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

          {/* Right Controls: Install App (when available) + Active AI Model Pill + 8-Look Picker + Shuffle + Refresh */}
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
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
                Install App
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              title="Open AI Brief & switch AI model"
              className="pressable inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-bold border cursor-pointer"
              style={{
                backgroundColor: 'var(--tint-lavender-bg)',
                borderColor: 'var(--tint-lavender-border)',
                color: 'var(--tint-lavender-ink)',
              }}
            >
              <Sparkles size={13} strokeWidth={2} />
              <span className="max-w-[130px] truncate">{activeModel.label}</span>
            </button>

            {/* 8-Look Picker Popover */}
            <div className="relative" ref={lookMenuRef}>
              <button
                type="button"
                aria-expanded={lookMenuOpen}
                aria-haspopup="menu"
                onClick={() => setLookMenuOpen((v) => !v)}
                className="pressable inline-flex items-center gap-2 px-3 py-2 rounded-full text-[12px] font-bold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Palette size={13} strokeWidth={2} />
                <span>{currentLook.label}</span>
                <span className="inline-flex items-center -space-x-1">
                  {currentLook.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="w-2.5 h-2.5 rounded-full border"
                      style={{
                        backgroundColor: hex,
                        borderColor: 'var(--bg-card)',
                      }}
                    />
                  ))}
                </span>
                <ChevronDown size={13} strokeWidth={2} />
              </button>

              {lookMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-[300px] sm:w-[340px] p-3 rounded-[18px] border z-50"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: 'var(--shadow-card)',
                    transformOrigin: 'top right',
                  }}
                >
                  <div className="flex items-center justify-between px-1 mb-2.5">
                    <span className="text-[12px] font-bold">Choose a look (8)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setState((s) => ({ ...s, look: getRandomOtherLook(s.look) }));
                      }}
                      className="pressable inline-flex items-center gap-1 text-[11.5px] font-bold cursor-pointer"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      <Shuffle size={11} strokeWidth={2.25} />
                      Shuffle
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LOOK_CATALOG.map((look) => {
                      const active = state.look === look.id;
                      return (
                        <button
                          key={look.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setState((s) => ({
                              ...s,
                              look: look.id as LookTheme,
                              darkMode: look.isDark ? true : false,
                            }));
                            setLookMenuOpen(false);
                          }}
                          className="pressable flex items-start justify-between gap-2 p-2.5 rounded-[12px] border text-left cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                            borderColor: active
                              ? 'var(--border-strong)'
                              : 'var(--border-hairline)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[12.5px] font-bold">{look.label}</span>
                              {active && <Check size={12} strokeWidth={2.5} />}
                            </div>
                            <p
                              className="text-[10.5px] mt-0.5 truncate"
                              style={{ color: 'var(--ink-muted)' }}
                            >
                              {look.tagline}
                            </p>
                            <div className="flex items-center gap-1 mt-1.5">
                              {look.swatches.map((hex, i) => (
                                <span
                                  key={i}
                                  className="w-3.5 h-3.5 rounded-full border"
                                  style={{
                                    backgroundColor: hex,
                                    borderColor: 'var(--border-hairline)',
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleDarkMode}
              aria-pressed={isDarkActive}
              title={isDarkActive ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDarkActive ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="pressable inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-bold border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              {isDarkActive ? <Sun size={14} strokeWidth={2} /> : <Moon size={14} strokeWidth={2} />}
              <span>{isDarkActive ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setState((s) => {
                  const nextLook = getRandomOtherLook(s.look);
                  return { ...s, look: nextLook, darkMode: getLookMeta(nextLook).isDark };
                })
              }
              title="Shuffle to a different look"
              aria-label="Shuffle dashboard look"
              className="pressable p-2 rounded-full border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <Shuffle size={14} strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              className="pressable inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-bold border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              <RefreshCw
                size={13}
                strokeWidth={2.25}
                className={isRefreshing ? 'animate-spin' : ''}
              />
              Refresh
            </button>
          </div>
        </header>

        {/* HORIZONTAL PILL NAVIGATION */}
        <nav
          aria-label="Dashboard areas"
          className="flex items-center gap-2 overflow-x-auto pb-2 mb-6"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`pressable shrink-0 inline-flex items-center gap-2 px-4 py-2 text-[13.5px] font-bold border cursor-pointer ${
                  isNotebook ? 'rounded-[12px]' : 'rounded-full'
                }`}
                style={{
                  backgroundColor: active ? tab.colorVar : 'var(--bg-pill-inactive)',
                  borderColor: active ? 'transparent' : 'var(--border-hairline)',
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
            {activeTab === 'home' && (
            <HomeView
              state={state}
              onNavigate={setActiveTab}
              onToggleTask={(id) =>
                setState((s) => ({
                  ...s,
                  tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
                }))
              }
              onAddLockInTask={(title) =>
                setState((s) => ({
                  ...s,
                  tasks: [
                    {
                      id: createUuid(),
                      title: title.slice(0, 140),
                      dueDate: formatISODate(new Date()),
                      priority: 'high',
                      lockIn: true,
                      done: false,
                      score: 25,
                    },
                    ...s.tasks,
                  ],
                }))
              }
              onDeleteTask={(id) =>
                setState((s) => ({
                  ...s,
                  tasks: s.tasks.filter((t) => t.id !== id),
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
              onToggleTask={(id) =>
                setState((s) => ({
                  ...s,
                  tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
                }))
              }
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
              onAddTask={(task: Omit<TaskItem, 'id'>) =>
                setState((s) => ({
                  ...s,
                  tasks: [{ ...task, id: createUuid() }, ...s.tasks],
                }))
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
                  return { ...s, events: [...kept, ...added] };
                });
              }}
            />
          )}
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
            className="pressable inline-flex items-center gap-1.5 font-semibold cursor-pointer"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <RotateCcw size={12} strokeWidth={2} />
            Clear all data
          </button>
        </footer>
      </div>
    </div>
  );
}

export default App;
