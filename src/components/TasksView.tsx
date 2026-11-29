import React, { useEffect, useRef, useState } from 'react';
import { CalendarPlus, Check, Pin, Plus, Trash2 } from 'lucide-react';
import { DashboardState, TaskItem } from '../types';
import { formatISODate } from '../data/seed';
import { COURSE_TINT, daysUntil, formatRelativeDay } from '../utils/schedule';

interface TasksViewProps {
  state: DashboardState;
  onToggleTask: (id: string) => void;
  onToggleLockIn: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddTask: (task: Omit<TaskItem, 'id'>) => void;
  onScheduleTask?: (id: string) => void;
  focusAddInputSignal?: number;
}

export const TasksView: React.FC<TasksViewProps> = ({
  state,
  onToggleTask,
  onToggleLockIn,
  onDeleteTask,
  onAddTask,
  onScheduleTask,
  focusAddInputSignal = 0,
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'locked' | 'done'>('active');
  const [courseFilter, setCourseFilter] = useState<string>('all');

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [dueDate, setDueDate] = useState(formatISODate(new Date()));
  const [priority, setPriority] = useState<TaskItem['priority']>('medium');
  const [lockIn, setLockIn] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusAddInputSignal > 0) {
      titleInputRef.current?.focus();
    }
  }, [focusAddInputSignal]);

  const courseById = new Map(state.courses.map((c) => [c.id, c]));
  const isNoir = state.look === 'noir';

  const visibleTasks = state.tasks
    .filter((t) => {
      if (filter === 'active' && t.done) return false;
      if (filter === 'done' && !t.done) return false;
      if (filter === 'locked' && !t.lockIn) return false;
      if (courseFilter !== 'all' && t.courseId !== courseFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return daysUntil(a.dueDate) - daysUntil(b.dueDate);
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTask({
      title: title.trim(),
      subtitle: subtitle.trim() || undefined,
      courseId: courseId || undefined,
      dueDate,
      priority,
      lockIn,
      done: false,
      score: priority === 'high' ? 30 : priority === 'medium' ? 20 : 10,
    });
    setTitle('');
    setSubtitle('');
    setLockIn(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Task List */}
      <div className="lg:col-span-8 surface-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'active', label: 'Active' },
                { id: 'locked', label: 'Locked in' },
                { id: 'done', label: 'Completed' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className="pressable px-3.5 py-1.5 rounded-full text-[12.5px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? isNoir
                        ? '#d8b76a'
                        : '#d4582a'
                      : 'var(--bg-subtle)',
                    color: active ? (isNoir ? '#121210' : '#ffffff') : 'var(--ink-secondary)',
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filter by course"
            className="text-[12.5px] px-3 py-1.5 rounded-full border font-semibold"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--ink-primary)',
            }}
          >
            <option value="all">All courses</option>
            {state.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2.5">
          {visibleTasks.length === 0 ? (
            <div
              className="rounded-[12px] p-6 text-center border border-dashed text-[13.5px]"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
            >
              Nothing in this view. Add a school assignment or personal task on the right.
            </div>
          ) : (
            visibleTasks.map((task) => {
              const course = task.courseId ? courseById.get(task.courseId) : undefined;
              const tint = course ? COURSE_TINT[course.color] : null;
              const diff = daysUntil(task.dueDate);
              const plannedEvent = state.events.find((e) => e.externalId === `task-slot-${task.id}`);
              return (
                <div
                  key={task.id}
                  className="group flex items-start justify-between gap-3 p-3.5 rounded-[12px] border"
                  style={{
                    backgroundColor: task.done ? 'var(--bg-subtle)' : 'var(--bg-card)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={`Toggle ${task.title}`}
                      className="pressable mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer"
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
                      {task.done && <Check size={12} strokeWidth={2.5} />}
                    </button>

                    <div className="min-w-0">
                      <p
                        className={`text-[14px] font-semibold leading-snug ${
                          task.done ? 'line-through opacity-55' : ''
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.subtitle && (
                        <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                          {task.subtitle}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        {course && tint && (
                          <span
                            className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: tint.bg, color: tint.ink }}
                          >
                            {course.code}
                          </span>
                        )}
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums"
                          style={{
                            backgroundColor:
                              !task.done && diff <= 0
                                ? 'var(--tint-rose-bg)'
                                : 'var(--bg-subtle)',
                            color:
                              !task.done && diff <= 0
                                ? 'var(--tint-rose-ink)'
                                : 'var(--ink-secondary)',
                          }}
                        >
                          {formatRelativeDay(task.dueDate)}
                        </span>
                        {task.priority === 'high' && !task.done && (
                          <span
                            className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor: 'var(--tint-amber-bg)',
                              color: 'var(--tint-amber-ink)',
                            }}
                          >
                            High priority
                          </span>
                        )}
                        {plannedEvent && (
                          <span
                            className="badge-pop text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                            style={{
                              backgroundColor: 'var(--tint-mint-bg)',
                              color: 'var(--tint-mint-ink)',
                            }}
                          >
                            Planned {formatRelativeDay(plannedEvent.date)} {plannedEvent.startTime}–{plannedEvent.endTime}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!task.done && onScheduleTask && !plannedEvent && (
                      <button
                        type="button"
                        onClick={() => onScheduleTask(task.id)}
                        title="Schedule into next free 60m slot"
                        aria-label={`Plan ${task.title}`}
                        className="pressable inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full text-[11.5px] font-bold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--tint-sky-bg)',
                          color: 'var(--tint-sky-ink)',
                        }}
                      >
                        <CalendarPlus size={12} strokeWidth={2} />
                        Plan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleLockIn(task.id)}
                      title={
                        task.lockIn ? 'Unpin from Lock in these 3' : 'Pin to Lock in these 3'
                      }
                      aria-label="Toggle lock in today"
                      className="pressable p-1.5 rounded-lg cursor-pointer"
                      style={{
                        color: task.lockIn ? (isNoir ? '#d8b76a' : '#d4582a') : 'var(--ink-muted)',
                        backgroundColor: task.lockIn ? 'var(--tint-amber-bg)' : 'transparent',
                      }}
                    >
                      <Pin size={14} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`Delete ${task.title}`}
                      className="pressable opacity-50 group-hover:opacity-100 p-1.5 rounded-lg cursor-pointer"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Add Task Form */}
      <form onSubmit={handleSubmit} className="lg:col-span-4 surface-card p-5 flex flex-col gap-3">
        <h3 className="text-[15.5px] font-bold">New task or assignment</h3>
        <input
          id="new-task-title"
          ref={titleInputRef}
          type="text"
          required
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to get done?"
          className="text-[13.5px] px-3 py-2.5 rounded-[10px] border bg-transparent"
          style={{ borderColor: 'var(--border-strong)' }}
        />
        <input
          type="text"
          maxLength={200}
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          placeholder="Details or chapter notes (optional)"
          className="text-[13px] px-3 py-2 rounded-[10px] border bg-transparent"
          style={{ borderColor: 'var(--border-strong)' }}
        />

        <div className="grid grid-cols-2 gap-2">
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="text-[13px] px-2.5 py-2 rounded-[10px] border"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--ink-primary)',
            }}
          >
            <option value="">Personal / General</option>
            {state.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskItem['priority'])}
            className="text-[13px] px-2.5 py-2 rounded-[10px] border"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--ink-primary)',
            }}
          >
            <option value="high">High priority</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div>
          <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--ink-muted)' }}>
            Due date
          </label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full text-[13px] px-3 py-2 rounded-[10px] border bg-transparent tabular-nums"
            style={{ borderColor: 'var(--border-strong)' }}
          />
        </div>

        <label className="flex items-center gap-2 text-[13px] font-medium cursor-pointer py-1">
          <input
            type="checkbox"
            checked={lockIn}
            onChange={(e) => setLockIn(e.target.checked)}
          />
          Pin to Home &ldquo;Lock in these 3&rdquo;
        </label>

        <button
          type="submit"
          className="pressable w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-[13.5px] font-bold cursor-pointer"
          style={{
            backgroundColor: isNoir ? '#d8b76a' : '#d4582a',
            color: isNoir ? '#121210' : '#ffffff',
          }}
        >
          <Plus size={15} strokeWidth={2.25} />
          Add task
        </button>
      </form>
    </div>
  );
};
