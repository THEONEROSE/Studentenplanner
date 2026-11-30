import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  Link2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DashboardState, TabId } from '../types';
import { DAILY_QUOTES } from '../data/seed';
import {
  COURSE_TINT,
  daysUntil,
  detectClashes,
  findFreeWindows,
  formatRelativeDay,
  getNext7Days,
  minutesToTime,
  timeToMinutes,
} from '../utils/schedule';

interface HomeViewProps {
  state: DashboardState;
  onNavigate: (tab: TabId) => void;
  onToggleTask: (id: string) => void;
  onAddLockInTask: (title: string) => void;
  onDeleteTask: (id: string) => void;
  onScheduleTask?: (id: string) => void;
  onQuickBlockSlot?: (date: string, startTime: string, endTime: string) => void;
  onCycleQuote: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  state,
  onNavigate,
  onToggleTask,
  onAddLockInTask,
  onDeleteTask,
  onScheduleTask,
  onQuickBlockSlot,
  onCycleQuote,
}) => {
  const days = getNext7Days();
  const todayIso = days[0].iso;
  const [selectedDay, setSelectedDay] = useState<string>(todayIso);
  const [quickTask, setQuickTask] = useState('');
  const quickInputRef = useRef<HTMLInputElement>(null);

  const isCleanSlate =
    state.courses.length === 0 && state.events.length === 0 && state.tasks.length === 0;
  const todayFreeWindows = findFreeWindows(state.events, todayIso, 8 * 60 + 30, 20 * 60, 60);
  const longestFreeToday = [...todayFreeWindows].sort(
    (a, b) => b.durationMinutes - a.durationMinutes
  )[0];
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const nextUpEvent = [...state.events]
    .filter((e) => e.date === todayIso && timeToMinutes(e.endTime) > nowMinutes)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))[0];

  const { clashingIds, clashes } = detectClashes(state.events);
  const lockInTasks = state.tasks.filter((t) => t.lockIn).slice(0, 5);
  const lockInDone = lockInTasks.filter((t) => t.done).length;
  const lockInTotal = Math.max(lockInTasks.length, 3);

  const todayEvents = state.events.filter((e) => e.date === todayIso);
  const dueThisWeekCount = state.tasks.filter(
    (t) => !t.done && daysUntil(t.dueDate) <= 7
  ).length;

  // Build smart Heads Up items
  const headsUpItems: {
    id: string;
    badge: string;
    text: string;
    tone: 'rose' | 'amber' | 'lavender' | 'sky';
    target: TabId;
  }[] = [];

  if (clashes.length > 0) {
    const c = clashes[0];
    headsUpItems.push({
      id: 'hu-clash',
      badge: 'Clash',
      text: `${formatRelativeDay(c.date)}: ${c.eventA.title} (${c.eventA.startTime}) overlaps ${c.eventB.title} (${c.eventB.startTime}).`,
      tone: 'rose',
      target: 'agenda',
    });
  }

  const urgentTask = state.tasks
    .filter((t) => !t.done && daysUntil(t.dueDate) <= 1)
    .sort((a, b) => daysUntil(a.dueDate) - daysUntil(b.dueDate))[0];

  if (urgentTask) {
    const diff = daysUntil(urgentTask.dueDate);
    headsUpItems.push({
      id: 'hu-due',
      badge: diff < 0 ? 'Late' : diff === 0 ? 'Due today' : 'Due tmrw',
      text: `${urgentTask.title}${urgentTask.subtitle ? ` — ${urgentTask.subtitle}` : ''}`,
      tone: 'amber',
      target: 'tasks',
    });
  }

  const nextExam = [...state.exams]
    .filter((ex) => daysUntil(ex.date) >= 0)
    .sort((a, b) => daysUntil(a.date) - daysUntil(b.date))[0];

  if (nextExam) {
    const diff = daysUntil(nextExam.date);
    const remainingTopics = nextExam.topics.filter((t) => !t.done).length;
    headsUpItems.push({
      id: 'hu-exam',
      badge: diff === 0 ? 'Today' : `In ${diff}d`,
      text: `${nextExam.title} · ${remainingTopics} revision topic${remainingTopics === 1 ? '' : 's'} left to cover.`,
      tone: 'lavender',
      target: 'study',
    });
  }

  const remainingTasks = state.tasks.filter((t) => !t.done).length;
  headsUpItems.push({
    id: 'hu-queue',
    badge: String(remainingTasks),
    text: `open school & agenda task${remainingTasks === 1 ? '' : 's'} queued across your courses.`,
    tone: 'sky',
    target: 'tasks',
  });

  // Compute free time suggestions across the next 3 days
  const freeSuggestions = days.slice(0, 3).flatMap((d) => {
    const windows = findFreeWindows(state.events, d.iso, 9 * 60, 19 * 60, 90);
    if (windows.length === 0) return [];
    const best = windows[0];
    const nextPending = state.tasks.find((t) => !t.done);
    const suggestion =
      d.iso === todayIso && nextPending
        ? `Deep work block for ${nextPending.title}`
        : d.label === 'Tmrw' && nextExam
        ? `Past paper revision for ${nextExam.title}`
        : 'Open study & recharge window';
    return [
      {
        dayLabel: d.label,
        window: `${best.startTime}–${best.endTime}`,
        suggestion,
      },
    ];
  });

  const selectedDayEvents = state.events
    .filter((e) => e.date === selectedDay)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const quote = DAILY_QUOTES[state.quoteIndex % DAILY_QUOTES.length];
  const isNotebook = state.look === 'notebook';
  const isNoir = state.look === 'noir' || state.look === 'editorial';

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTask.trim();
    if (!trimmed) return;
    onAddLockInTask(trimmed);
    setQuickTask('');
  };

  const courseById = new Map(state.courses.map((c) => [c.id, c]));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN (7 cols on desktop) */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        {/* Clean-Slate Guided Start Card (auto-hides once any data exists) */}
        {isCleanSlate && (
          <section
            aria-label="Get started"
            className="surface-card p-5 border"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <p
              className="text-[11px] font-bold uppercase tracking-[0.14em]"
              style={{ color: 'var(--ink-muted)' }}
            >
              Start in 30 seconds
            </p>
            <h2 className="text-[19px] font-extrabold tracking-[-0.02em] mt-1">
              Bring in your school timetable or add today&apos;s first focus.
            </h2>
            <p className="text-[13px] mt-1" style={{ color: 'var(--ink-muted)' }}>
              Canvas and PortaalvoorTalent feeds auto-import your lessons, courses, and deadlines.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => onNavigate('sync')}
                className="pressable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full text-[13px] font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                <Link2 size={14} strokeWidth={2.25} />
                Connect Canvas / Portaal
              </button>
              <button
                type="button"
                onClick={() => quickInputRef.current?.focus()}
                className="pressable inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-full text-[13px] font-bold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Plus size={14} strokeWidth={2.25} />
                Add your first task
              </button>
            </div>
          </section>
        )}

        {/* Next Up + Live Clash / Free-Window Cockpit Strip */}
        {!isCleanSlate && (
          <section aria-label="Today cockpit" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="pressable surface-card p-4 text-left cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-bold uppercase tracking-[0.12em]"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Next up today
                </span>
                <Clock size={13} strokeWidth={2} style={{ color: 'var(--ink-muted)' }} />
              </div>
              {nextUpEvent ? (
                <>
                  <p className="text-[15px] font-bold mt-1.5 truncate">{nextUpEvent.title}</p>
                  <p className="text-[12.5px] tabular-nums mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                    {nextUpEvent.startTime}–{nextUpEvent.endTime}
                    {nextUpEvent.location ? ` · ${nextUpEvent.location}` : ''}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[15px] font-bold mt-1.5">Clear for the rest of today</p>
                  <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                    Open Agenda to review the week
                  </p>
                </>
              )}
            </button>

            <div
              className="surface-card p-4 flex flex-col justify-between gap-2"
              style={
                clashes.length > 0
                  ? {
                      backgroundColor: 'var(--tint-rose-bg)',
                      borderColor: 'var(--tint-rose-border)',
                    }
                  : undefined
              }
            >
              {clashes.length > 0 ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em]"
                      style={{ color: 'var(--tint-rose-ink)' }}
                    >
                      <AlertTriangle size={13} strokeWidth={2.25} />
                      {clashes.length} clash{clashes.length === 1 ? '' : 'es'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('agenda')}
                      className="pressable pressable-link text-[11.5px] font-bold underline cursor-pointer"
                      style={{ color: 'var(--tint-rose-ink)' }}
                    >
                      Fix in Agenda
                    </button>
                  </div>
                  <p className="text-[13px] font-semibold truncate" style={{ color: 'var(--tint-rose-ink)' }}>
                    {clashes[0].eventA.title} overlaps {clashes[0].eventB.title}
                  </p>
                </>
              ) : longestFreeToday ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-bold uppercase tracking-[0.12em]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      Best free window
                    </span>
                    {onQuickBlockSlot && (
                      <button
                        type="button"
                        onClick={() => {
                          const endMin = Math.min(
                            timeToMinutes(longestFreeToday.startTime) + 60,
                            timeToMinutes(longestFreeToday.endTime)
                          );
                          onQuickBlockSlot(todayIso, longestFreeToday.startTime, minutesToTime(endMin));
                        }}
                        className="pressable inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--tint-mint-bg)',
                          color: 'var(--tint-mint-ink)',
                        }}
                      >
                        <CalendarPlus size={11} strokeWidth={2.25} />
                        Block 1h
                      </button>
                    )}
                  </div>
                  <p className="text-[15px] font-bold tabular-nums">
                    {longestFreeToday.startTime}–{longestFreeToday.endTime}
                  </p>
                  <p className="text-[12px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                    {Math.floor(longestFreeToday.durationMinutes / 60)}h{' '}
                    {longestFreeToday.durationMinutes % 60 > 0
                      ? `${longestFreeToday.durationMinutes % 60}m `
                      : ''}
                    open today · 0 clashes
                  </p>
                </>
              ) : (
                <p className="text-[13px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  Schedule is packed today · 0 clashes
                </p>
              )}
            </div>
          </section>
        )}

        {/* Daily Focus / Quote Banner */}
        <button
          type="button"
          onClick={onCycleQuote}
          title="Click for another daily focus note"
          className="pressable relative w-full text-left rounded-[18px] px-5 py-4 border cursor-pointer"
          style={{
            background: 'var(--banner-bg)',
            borderColor: isNoir ? 'rgba(216,183,106,0.28)' : 'var(--border-hairline)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {isNotebook && <span className="washi-tape" aria-hidden="true" />}
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span
              className="text-[11px] font-bold uppercase tracking-[0.14em]"
              style={{ color: isNoir ? '#d8b76a' : 'var(--banner-muted)' }}
            >
              {quote.source}
            </span>
            <Sparkles
              size={14}
              strokeWidth={1.75}
              style={{ color: isNoir ? '#d8b76a' : 'var(--banner-muted)' }}
            />
          </div>
          <p
            className={
              isNoir
                ? 'font-editorial italic text-[20px] leading-snug'
                : isNotebook
                ? 'font-handwritten text-[23px] leading-snug'
                : 'text-[15px] font-semibold leading-snug'
            }
            style={{ color: 'var(--banner-ink)' }}
          >
            {quote.text}
          </p>
        </button>

        {/* HEADS UP */}
        <section aria-label="Heads Up">
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h2
              className="text-[11px] font-bold uppercase tracking-[0.14em]"
              style={{ color: 'var(--ink-muted)' }}
            >
              Heads Up
            </h2>
            <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
              Auto-checked from your week
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {headsUpItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.target)}
                className="pressable group w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[14px] border text-left cursor-pointer"
                style={{
                  backgroundColor: `var(--tint-${item.tone}-bg)`,
                  borderColor: `var(--tint-${item.tone}-border)`,
                  color: `var(--tint-${item.tone}-ink)`,
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="shrink-0 text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums"
                    style={{
                      backgroundColor: `var(--tint-${item.tone}-badge-bg)`,
                      color: `var(--tint-${item.tone}-ink)`,
                    }}
                  >
                    {item.badge}
                  </span>
                  <span className="text-[13.5px] font-medium truncate">
                    {item.text}
                  </span>
                </div>
                <ChevronRight
                  size={15}
                  strokeWidth={2}
                  className="shrink-0 opacity-60 group-hover:translate-x-0.5 transition-transform duration-150"
                />
              </button>
            ))}
          </div>
        </section>

        {/* LOCK IN THESE 3 */}
        <section aria-label="Lock in these 3" className="surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[17px] font-bold tracking-[-0.02em]">
                Lock in these {lockInTotal}
              </h2>
              <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                Highest-impact school & agenda moves for today
              </p>
            </div>
            <div
              className="shrink-0 whitespace-nowrap flex items-center gap-2 text-[12.5px] font-semibold px-3 py-1 rounded-full tabular-nums"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--ink-secondary)',
              }}
            >
              <span>
                {lockInDone} of {lockInTotal} done
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {lockInTasks.length === 0 ? (
              <div
                className="rounded-[12px] p-4 text-[13.5px] text-center border border-dashed"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-muted)',
                }}
              >
                No priority items locked in yet. Add your top focus below.
              </div>
            ) : (
              lockInTasks.map((task) => {
                const course = task.courseId ? courseById.get(task.courseId) : undefined;
                const tint = course ? COURSE_TINT[course.color] : null;
                const plannedEvent = state.events.find((e) => e.externalId === `task-slot-${task.id}`);
                return (
                  <div
                    key={task.id}
                    className="group flex items-center justify-between gap-3 px-3.5 py-3 rounded-[12px] border"
                    style={{
                      backgroundColor: task.done ? 'var(--bg-subtle)' : 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        aria-label={task.done ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                        className="pressable mt-0.5 w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer"
                        style={{
                          borderColor: task.done
                            ? '#1b8a5a'
                            : tint
                            ? tint.dot
                            : 'var(--border-strong)',
                          backgroundColor: task.done ? '#1b8a5a' : 'transparent',
                          color: '#ffffff',
                        }}
                      >
                        {task.done && <Check size={13} strokeWidth={2.5} />}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-[14px] font-semibold leading-snug ${
                            task.done ? 'line-through opacity-55' : ''
                          }`}
                        >
                          {task.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          {course && tint && (
                            <span
                              className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: tint.bg, color: tint.ink }}
                            >
                              {course.code}
                            </span>
                          )}
                          <span
                            className="text-[12px] tabular-nums"
                            style={{ color: 'var(--ink-muted)' }}
                          >
                            {task.subtitle ? task.subtitle : `Due ${formatRelativeDay(task.dueDate)}`}
                          </span>
                          {plannedEvent && (
                            <span
                              className="badge-pop text-[10.5px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                              style={{
                                backgroundColor: 'var(--tint-mint-bg)',
                                color: 'var(--tint-mint-ink)',
                              }}
                            >
                              Planned {plannedEvent.startTime}–{plannedEvent.endTime}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!task.done && onScheduleTask && !plannedEvent && (
                        <button
                          type="button"
                          onClick={() => onScheduleTask(task.id)}
                          aria-label={`Plan ${task.title}`}
                          className="pressable inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-full text-[11px] font-bold cursor-pointer"
                          style={{
                            backgroundColor: 'var(--tint-sky-bg)',
                            color: 'var(--tint-sky-ink)',
                          }}
                        >
                          <CalendarPlus size={11} strokeWidth={2.25} />
                          Plan
                        </button>
                      )}
                      {task.priority === 'high' && !task.done && !plannedEvent && (
                        <span
                          className="hidden sm:inline text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                          style={{
                            backgroundColor: 'var(--tint-rose-bg)',
                            color: 'var(--tint-rose-ink)',
                          }}
                        >
                          Priority
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="pressable opacity-0 group-hover:opacity-100 focus-visible:opacity-100 w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Inline quick add */}
          <form onSubmit={handleQuickAdd} className="mt-3.5 flex items-center gap-2">
            <input
              ref={quickInputRef}
              type="text"
              maxLength={140}
              value={quickTask}
              onChange={(e) => setQuickTask(e.target.value)}
              placeholder="Add something for today..."
              className="flex-1 text-[13.5px] px-3.5 py-2.5 rounded-[12px] border bg-transparent"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            />
            <button
              type="submit"
              className="pressable inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-[13px] font-bold cursor-pointer"
              style={{
                backgroundColor: isNoir ? '#d8b76a' : '#1a1917',
                color: isNoir ? '#121210' : '#ffffff',
              }}
            >
              <Plus size={14} strokeWidth={2.25} />
              Add
            </button>
          </form>
        </section>
      </div>

      {/* RIGHT COLUMN (5 cols on desktop) */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        {/* AT A GLANCE (4-tile pastel KPI strip) */}
        <section aria-label="At a glance">
          <h2
            className="text-[13px] font-bold mb-2.5 px-0.5"
            style={{ color: 'var(--ink-primary)' }}
          >
            At a glance
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="pressable text-left rounded-[16px] p-3.5 border cursor-pointer"
              style={{
                backgroundColor: 'var(--tint-rose-bg)',
                borderColor: 'var(--tint-rose-border)',
              }}
            >
              <p
                className="text-[11.5px] font-semibold"
                style={{ color: 'var(--tint-rose-ink)' }}
              >
                Events today
              </p>
              <p className="text-[22px] font-extrabold tracking-[-0.02em] mt-1 tabular-nums">
                {todayEvents.length}
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--tint-rose-ink)' }}>
                {clashes.filter((c) => c.date === todayIso).length > 0
                  ? '1 overlap to fix'
                  : 'All clear'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="pressable text-left rounded-[16px] p-3.5 border cursor-pointer"
              style={{
                backgroundColor: 'var(--tint-amber-bg)',
                borderColor: 'var(--tint-amber-border)',
              }}
            >
              <p
                className="text-[11.5px] font-semibold"
                style={{ color: 'var(--tint-amber-ink)' }}
              >
                Due this week
              </p>
              <p className="text-[22px] font-extrabold tracking-[-0.02em] mt-1 tabular-nums">
                {dueThisWeekCount}
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--tint-amber-ink)' }}>
                across {state.courses.length} courses
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('study')}
              className="pressable text-left rounded-[16px] p-3.5 border cursor-pointer"
              style={{
                backgroundColor: 'var(--tint-mint-bg)',
                borderColor: 'var(--tint-mint-border)',
              }}
            >
              <p
                className="text-[11.5px] font-semibold"
                style={{ color: 'var(--tint-mint-ink)' }}
              >
                Study streak
              </p>
              <p className="text-[22px] font-extrabold tracking-[-0.02em] mt-1 tabular-nums">
                {state.studyStreakDays}d
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--tint-mint-ink)' }}>
                consistent week
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('study')}
              className="pressable text-left rounded-[16px] p-3.5 border cursor-pointer"
              style={{
                backgroundColor: 'var(--tint-lavender-bg)',
                borderColor: 'var(--tint-lavender-border)',
              }}
            >
              <p
                className="text-[11.5px] font-semibold"
                style={{ color: 'var(--tint-lavender-ink)' }}
              >
                Focus today
              </p>
              <p className="text-[22px] font-extrabold tracking-[-0.02em] mt-1 tabular-nums">
                {state.focusMinutesToday}m
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--tint-lavender-ink)' }}>
                open timer ↗
              </p>
            </button>
          </div>
        </section>

        {/* YOUR FREE TIME THIS WEEK */}
        <section aria-label="Your free time" className="surface-card p-5">
          <div className="mb-3">
            <h2 className="text-[15.5px] font-bold tracking-[-0.015em]">
              Your free time this week
            </h2>
            <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Open gaps in your agenda, paired with what matters next.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {freeSuggestions.map((item) => (
              <div
                key={`${item.dayLabel}-${item.window}`}
                className="flex items-start gap-3 px-3 py-2.5 rounded-[12px]"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <span
                  className="text-[11.5px] font-bold w-11 shrink-0 pt-0.5"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {item.dayLabel}
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold leading-snug">
                    {item.suggestion}
                  </p>
                  <p
                    className="text-[11.5px] mt-0.5 tabular-nums flex items-center gap-1"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <Clock size={11} strokeWidth={2} />
                    {item.window} free
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* COMING UP · 7 DAYS */}
        <section aria-label="Coming up 7 days" className="surface-card p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-[15.5px] font-bold tracking-[-0.015em]">
              Coming up · 7 days
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="pressable pressable-link text-[12px] font-semibold cursor-pointer"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Full agenda →
            </button>
          </div>

          {/* 7-day interactive strip */}
          <div className="grid grid-cols-7 gap-1.5 mb-4">
            {days.map((d) => {
              const active = d.iso === selectedDay;
              const count = state.events.filter((e) => e.date === d.iso).length;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDay(d.iso)}
                  className="pressable flex flex-col items-center py-2 px-1 rounded-[12px] border cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? isNoir
                        ? 'rgba(216,183,106,0.16)'
                        : 'var(--tint-sky-bg)'
                      : 'var(--bg-subtle)',
                    borderColor: active
                      ? isNoir
                        ? '#d8b76a'
                        : '#4c5ee8'
                      : 'transparent',
                  }}
                >
                  <span className="text-[13.5px] font-bold tabular-nums">
                    {d.dayNum}
                  </span>
                  <span
                    className="text-[10.5px] font-medium"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {d.label}
                  </span>
                  <span
                    className="mt-1 w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        count > 0
                          ? active
                            ? isNoir
                              ? '#d8b76a'
                              : '#4c5ee8'
                            : 'var(--ink-muted)'
                          : 'transparent',
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Selected day agenda list */}
          <div className="flex flex-col gap-2">
            {selectedDayEvents.length === 0 ? (
              <p
                className="text-[13px] py-3 text-center"
                style={{ color: 'var(--ink-muted)' }}
              >
                No classes or events scheduled for this day.
              </p>
            ) : (
              selectedDayEvents.map((ev) => {
                const isClash = clashingIds.has(ev.id);
                const course = ev.courseId ? courseById.get(ev.courseId) : undefined;
                return (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2.5 py-2 border-b last:border-b-0"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="text-[12px] font-semibold tabular-nums shrink-0 w-11"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {ev.startTime}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold truncate">
                          {ev.title}
                        </p>
                        {ev.location && (
                          <p
                            className="text-[11.5px] truncate"
                            style={{ color: 'var(--ink-muted)' }}
                          >
                            {course ? `${course.code} · ` : ''}
                            {ev.location}
                          </p>
                        )}
                      </div>
                    </div>
                    {isClash && (
                      <span
                        className="shrink-0 text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'var(--tint-rose-bg)',
                          color: 'var(--tint-rose-ink)',
                        }}
                      >
                        clash
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
