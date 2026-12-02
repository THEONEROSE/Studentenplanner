import React, { useState } from 'react';
import { AlertTriangle, CalendarPlus, Clock, ExternalLink, MapPin, Plus, Trash2 } from 'lucide-react';
import { AgendaEvent, DashboardState } from '../types';
import { COURSE_TINT, detectClashes, findFreeWindows, getNext7Days, timeToMinutes } from '../utils/schedule';
import { sanitizeHttpsUrl } from '../utils/security';

interface AgendaViewProps {
  state: DashboardState;
  onAddEvent: (event: Omit<AgendaEvent, 'id'>) => void;
  onDeleteEvent: (id: string) => void;
  onClearAllEvents?: () => void;
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  state,
  onAddEvent,
  onDeleteEvent,
  onClearAllEvents,
}) => {
  const days = getNext7Days();
  const [selectedDay, setSelectedDay] = useState(days[0].iso);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:00');
  const [category, setCategory] = useState<AgendaEvent['category']>('study');
  const [courseId, setCourseId] = useState('');
  const [location, setLocation] = useState('');

  const { clashingIds, clashes } = detectClashes(state.events);
  const dayClashes = clashes.filter((c) => c.date === selectedDay);
  const dayEvents = state.events
    .filter((e) => e.date === selectedDay)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  const freeWindows = findFreeWindows(state.events, selectedDay, 8 * 60 + 30, 20 * 60, 60);
  const courseById = new Map(state.courses.map((c) => [c.id, c]));
  const isNoir = state.look === 'noir';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddEvent({
      title: title.trim(),
      date: selectedDay,
      startTime,
      endTime,
      category,
      courseId: courseId || undefined,
      location: location.trim() || undefined,
    });
    setTitle('');
    setLocation('');
  };

  const handleQuickBlock = (start: string, end: string) => {
    onAddEvent({
      title: 'Protected Study Block',
      date: selectedDay,
      startTime: start,
      endTime: end,
      category: 'study',
      location: 'Library / Desk',
    });
  };

  const selectedDayObj = days.find((d) => d.iso === selectedDay) ?? days[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: 7-day schedule */}
      <div className="lg:col-span-8 flex flex-col gap-5">
        <div className="surface-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[18px] font-bold tracking-[-0.02em]">
                {selectedDayObj.fullLabel}
              </h2>
              <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                {dayEvents.length} scheduled item{dayEvents.length === 1 ? '' : 's'} · click any day to inspect
              </p>
            </div>
            {state.events.length > 0 && onClearAllEvents && (
              <button
                type="button"
                onClick={onClearAllEvents}
                className="pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold border cursor-pointer"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <Trash2 size={12} strokeWidth={2} />
                Clear all ({state.events.length})
              </button>
            )}
          </div>

          <div className="grid grid-cols-7 gap-2 mb-5">
            {days.map((d) => {
              const active = d.iso === selectedDay;
              const count = state.events.filter((e) => e.date === d.iso).length;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDay(d.iso)}
                  className="pressable flex flex-col items-center py-2.5 px-1 rounded-[12px] border cursor-pointer"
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
                  <span className="text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                    {d.weekdayShort}
                  </span>
                  <span className="text-[16px] font-bold tabular-nums mt-0.5">{d.dayNum}</span>
                  <span className="text-[10.5px] mt-0.5 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                    {count > 0 ? `${count} ev` : 'free'}
                  </span>
                </button>
              );
            })}
          </div>

          {dayClashes.length > 0 && (
            <div
              className="flex items-start gap-2.5 p-3.5 rounded-[12px] border mb-4"
              style={{
                backgroundColor: 'var(--tint-rose-bg)',
                borderColor: 'var(--tint-rose-border)',
                color: 'var(--tint-rose-ink)',
              }}
            >
              <AlertTriangle size={16} strokeWidth={2} className="shrink-0 mt-0.5" />
              <div className="text-[13px]">
                <strong>
                  {dayClashes.length === 1
                    ? 'Schedule overlap detected:'
                    : `${dayClashes.length} schedule overlaps detected:`}
                </strong>{' '}
                {dayClashes[0].eventA.title} ({dayClashes[0].eventA.startTime}–
                {dayClashes[0].eventA.endTime}) overlaps {dayClashes[0].eventB.title} (
                {dayClashes[0].eventB.startTime}–{dayClashes[0].eventB.endTime})
                {dayClashes.length > 1 ? ` (+${dayClashes.length - 1} more).` : '.'}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            {dayEvents.length === 0 ? (
              <div
                className="rounded-[12px] p-6 text-center border border-dashed"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
              >
                Wide open day. Add a class, study block, or deadline from the panel on the right.
              </div>
            ) : (
              dayEvents.map((ev, idx) => {
                const isClash = clashingIds.has(ev.id);
                const course = ev.courseId ? courseById.get(ev.courseId) : undefined;
                const tint = course ? COURSE_TINT[course.color] : null;
                const nextEv = dayEvents[idx + 1];
                const gapMinutes = nextEv
                  ? timeToMinutes(nextEv.startTime) - timeToMinutes(ev.endTime)
                  : 0;
                const gapBarPct = Math.min(100, Math.max(18, Math.round((gapMinutes / 240) * 100)));
                const categoryAccent =
                  ev.category === 'deadline'
                    ? '#d24d4d'
                    : ev.category === 'study'
                    ? '#1b8a5a'
                    : ev.category === 'work'
                    ? '#c9881d'
                    : ev.category === 'class'
                    ? '#4c5ee8'
                    : 'var(--border-strong)';
                return (
                  <React.Fragment key={ev.id}>
                  <div
                    className="group flex items-start justify-between gap-3 p-3.5 rounded-[12px] border"
                    style={{
                      backgroundColor: isClash ? 'var(--tint-rose-bg)' : 'var(--bg-subtle)',
                      borderColor: isClash ? 'var(--tint-rose-border)' : 'var(--border-hairline)',
                      borderLeftWidth: '3px',
                      borderLeftColor: isClash ? '#d24d4d' : categoryAccent,
                    }}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-16 shrink-0 tabular-nums">
                        <p className="text-[13.5px] font-bold">{ev.startTime}</p>
                        <p className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                          {ev.endTime}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[14.5px] font-bold leading-snug">{ev.title}</p>
                          {isClash && (
                            <span
                              className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: 'var(--tint-rose-badge-bg)',
                                color: 'var(--tint-rose-ink)',
                              }}
                            >
                              Clash
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                          <span
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize"
                            style={{
                              backgroundColor: 'var(--bg-card)',
                              color: 'var(--ink-secondary)',
                              border: '1px solid var(--border-hairline)',
                            }}
                          >
                            {ev.category}
                          </span>
                          {course && tint && (
                            <span
                              className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: tint.bg, color: tint.ink }}
                            >
                              {course.code}
                            </span>
                          )}
                          {ev.source && ev.source !== 'manual' && (
                            <span
                              className="text-[10.5px] font-bold px-2 py-0.5 rounded-full uppercase tracking-[0.04em]"
                              style={{
                                backgroundColor:
                                  ev.source === 'portaal' || ev.source === 'mytimetable'
                                    ? 'var(--tint-amber-bg)'
                                    : ev.source === 'canvas'
                                    ? 'var(--tint-rose-bg)'
                                    : ev.source === 'teams' || ev.source === 'outlook'
                                    ? 'var(--tint-lavender-bg)'
                                    : 'var(--tint-sky-bg)',
                                color:
                                  ev.source === 'portaal' || ev.source === 'mytimetable'
                                    ? 'var(--tint-amber-ink)'
                                    : ev.source === 'canvas'
                                    ? 'var(--tint-rose-ink)'
                                    : ev.source === 'teams' || ev.source === 'outlook'
                                    ? 'var(--tint-lavender-ink)'
                                    : 'var(--tint-sky-ink)',
                              }}
                            >
                              {ev.source === 'portaal'
                                ? 'PortaalvoorTalent'
                                : ev.source === 'mytimetable'
                                ? 'MyTimetable'
                                : ev.source === 'canvas'
                                ? 'Canvas'
                                : ev.source}
                            </span>
                          )}
                          {sanitizeHttpsUrl(ev.joinUrl) && (
                            <a
                              href={sanitizeHttpsUrl(ev.joinUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="pressable inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                              style={{
                                backgroundColor: 'var(--tint-lavender-badge-bg)',
                                color: 'var(--tint-lavender-ink)',
                              }}
                            >
                              Join Teams
                              <ExternalLink size={10} strokeWidth={2.25} />
                            </a>
                          )}
                          {ev.location && (
                            <span
                              className="inline-flex items-center gap-1 text-[12px]"
                              style={{ color: 'var(--ink-muted)' }}
                            >
                              <MapPin size={12} strokeWidth={1.75} />
                              {ev.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteEvent(ev.id)}
                      aria-label={`Remove ${ev.title}`}
                      className="pressable opacity-50 group-hover:opacity-100 p-1.5 rounded-lg cursor-pointer"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                  {gapMinutes >= 45 && nextEv && (
                    <div
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-[10px] border border-dashed"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'transparent',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className="text-[11px] font-semibold tabular-nums shrink-0"
                          style={{ color: 'var(--ink-muted)' }}
                        >
                          {Math.floor(gapMinutes / 60) > 0 ? `${Math.floor(gapMinutes / 60)}h ` : ''}
                          {gapMinutes % 60 > 0 ? `${gapMinutes % 60}m ` : ''}
                          free · {ev.endTime}–{nextEv.startTime}
                        </span>
                        <div
                          className="hidden sm:block h-1.5 flex-1 rounded-full overflow-hidden"
                          style={{ backgroundColor: 'var(--bg-subtle)' }}
                          aria-hidden="true"
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${gapBarPct}%`,
                              backgroundColor: 'var(--tint-mint-ink)',
                              opacity: 0.45,
                            }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleQuickBlock(ev.endTime, nextEv.startTime)}
                        className="pressable inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--tint-mint-bg)',
                          color: 'var(--tint-mint-ink)',
                        }}
                      >
                        <CalendarPlus size={11} strokeWidth={2.25} />
                        Block
                      </button>
                    </div>
                  )}
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right: Add event + Free windows */}
      <div className="lg:col-span-4 flex flex-col gap-5">
        <form onSubmit={handleSubmit} className="surface-card p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 mb-1">
            <CalendarPlus size={16} strokeWidth={1.75} />
            <h3 className="text-[15px] font-bold">Add to {selectedDayObj.label}</h3>
          </div>

          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Class, study block, or appointment"
            className="w-full text-[13.5px] px-3 py-2.5 rounded-[10px] border bg-transparent"
            style={{ borderColor: 'var(--border-strong)' }}
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--ink-muted)' }}>
                Start
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full text-[13px] px-2.5 py-2 rounded-[10px] border bg-transparent tabular-nums"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--ink-muted)' }}>
                End
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full text-[13px] px-2.5 py-2 rounded-[10px] border bg-transparent tabular-nums"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AgendaEvent['category'])}
              className="text-[13px] px-2.5 py-2 rounded-[10px] border"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-card)',
                color: 'var(--ink-primary)',
              }}
            >
              <option value="class">Class</option>
              <option value="study">Study</option>
              <option value="work">Work Shift</option>
              <option value="deadline">Deadline</option>
              <option value="personal">Personal</option>
            </select>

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
              <option value="">No course</option>
              {state.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            maxLength={100}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location or room (optional)"
            className="w-full text-[13px] px-3 py-2 rounded-[10px] border bg-transparent"
            style={{ borderColor: 'var(--border-strong)' }}
          />

          <button
            type="submit"
            className="pressable mt-1 w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-[13.5px] font-bold cursor-pointer"
            style={{
              backgroundColor: isNoir ? '#d8b76a' : '#4c5ee8',
              color: isNoir ? '#121210' : '#ffffff',
            }}
          >
            <Plus size={15} strokeWidth={2.25} />
            Add to agenda
          </button>
        </form>

        {/* Protect free time */}
        <div className="surface-card p-5">
          <h3 className="text-[14.5px] font-bold mb-1">Open windows</h3>
          <p className="text-[12px] mb-3" style={{ color: 'var(--ink-muted)' }}>
            Protect a gap for uninterrupted schoolwork.
          </p>
          <div className="flex flex-col gap-2">
            {freeWindows.length === 0 ? (
              <p className="text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
                Fully booked between 08:30 and 20:00.
              </p>
            ) : (
              freeWindows.map((w) => (
                <div
                  key={`${w.startTime}-${w.endTime}`}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px]"
                  style={{ backgroundColor: 'var(--tint-lavender-bg)' }}
                >
                  <div className="tabular-nums">
                    <p
                      className="text-[13px] font-bold flex items-center gap-1.5"
                      style={{ color: 'var(--tint-lavender-ink)' }}
                    >
                      <Clock size={12} strokeWidth={2} />
                      {w.startTime}–{w.endTime}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--tint-lavender-ink)' }}>
                      {Math.floor(w.durationMinutes / 60)}h {w.durationMinutes % 60}m free
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickBlock(w.startTime, w.endTime)}
                    className="pressable text-[11.5px] font-bold px-2.5 py-1.5 rounded-full cursor-pointer"
                    style={{
                      backgroundColor: 'var(--tint-lavender-badge-bg)',
                      color: 'var(--tint-lavender-ink)',
                    }}
                  >
                    Block
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
