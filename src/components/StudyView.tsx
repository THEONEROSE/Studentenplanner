import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Pause,
  Play,
  Plus,
  RotateCcw,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { DashboardState, ExamItem, StudyNote } from '../types';
import { COURSE_TINT, daysUntil } from '../utils/schedule';

interface StudyViewProps {
  state: DashboardState;
  onLogFocusMinutes: (minutes: number) => void;
  onToggleExamTopic: (examId: string, topicId: string) => void;
  onAddExamTopic: (examId: string, label: string) => void;
  onAddExam: (exam: Omit<ExamItem, 'id'>) => void;
  onDeleteExam: (id: string) => void;
  onAddNote: (note: Omit<StudyNote, 'id' | 'updatedAt'>) => void;
  onDeleteNote: (id: string) => void;
}

const PRESETS = [
  { label: '25m Focus', minutes: 25 },
  { label: '50m Deep', minutes: 50 },
  { label: '5m Break', minutes: 5 },
];

export const StudyView: React.FC<StudyViewProps> = ({
  state,
  onLogFocusMinutes,
  onToggleExamTopic,
  onAddExamTopic,
  onAddExam,
  onDeleteExam,
  onAddNote,
  onDeleteNote,
}) => {
  const [presetMinutes, setPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});
  const [showExamForm, setShowExamForm] = useState(false);
  const [examTitle, setExamTitle] = useState('');
  const [examCourseId, setExamCourseId] = useState(state.courses[0]?.id ?? '');
  const [examDate, setExamDate] = useState('');
  const [examTime, setExamTime] = useState('10:00');
  const [examRoom, setExamRoom] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteCourseId, setNoteCourseId] = useState('');
  const [noteContent, setNoteContent] = useState('');

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (presetMinutes >= 15) {
            onLogFocusMinutes(presetMinutes);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, presetMinutes, onLogFocusMinutes]);

  const selectPreset = (mins: number) => {
    setRunning(false);
    setPresetMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const progress =
    presetMinutes > 0 ? ((presetMinutes * 60 - secondsLeft) / (presetMinutes * 60)) * 100 : 0;

  const courseById = new Map(state.courses.map((c) => [c.id, c]));
  const isNoir = state.look === 'noir';

  const handleAddExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || !examDate) return;
    onAddExam({
      title: examTitle.trim(),
      courseId: examCourseId || state.courses[0]?.id || '',
      date: examDate,
      time: examTime,
      room: examRoom.trim() || 'TBA',
      topics: [],
    });
    setExamTitle('');
    setExamDate('');
    setExamRoom('');
    setShowExamForm(false);
  };

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    onAddNote({
      title: noteTitle.trim(),
      courseId: noteCourseId || undefined,
      content: noteContent.trim(),
    });
    setNoteTitle('');
    setNoteContent('');
  };

  const sortedExams = [...state.exams].sort(
    (a, b) => daysUntil(a.date) - daysUntil(b.date)
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Exam Countdowns & Revision Checklists */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold tracking-[-0.02em]">
              Exams & Revision
            </h2>
            <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Tick off syllabus topics as you revise.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowExamForm((v) => !v)}
            className="pressable inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-bold cursor-pointer"
            style={{
              backgroundColor: isNoir ? '#d8b76a' : '#7b4ce2',
              color: isNoir ? '#121210' : '#ffffff',
            }}
          >
            <Plus size={14} strokeWidth={2.25} />
            {showExamForm ? 'Close' : 'Add exam'}
          </button>
        </div>

        {showExamForm && (
          <form onSubmit={handleAddExamSubmit} className="surface-card p-4 flex flex-col gap-3">
            <input
              type="text"
              required
              maxLength={120}
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder="Exam title (e.g., Calculus Quiz 3)"
              className="text-[13.5px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={examCourseId}
                onChange={(e) => setExamCourseId(e.target.value)}
                className="text-[12.5px] px-2.5 py-2 rounded-[10px] border"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--ink-primary)',
                }}
              >
                {state.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="text-[12.5px] px-2.5 py-2 rounded-[10px] border bg-transparent tabular-nums"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <input
                type="time"
                value={examTime}
                onChange={(e) => setExamTime(e.target.value)}
                className="text-[12.5px] px-2.5 py-2 rounded-[10px] border bg-transparent tabular-nums"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <input
                type="text"
                maxLength={60}
                value={examRoom}
                onChange={(e) => setExamRoom(e.target.value)}
                placeholder="Room"
                className="text-[12.5px] px-2.5 py-2 rounded-[10px] border bg-transparent"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
            <button
              type="submit"
              className="pressable self-start px-4 py-2 rounded-full text-[12.5px] font-bold cursor-pointer"
              style={{
                backgroundColor: isNoir ? '#d8b76a' : '#1a1917',
                color: isNoir ? '#121210' : '#ffffff',
              }}
            >
              Save exam
            </button>
          </form>
        )}

        {sortedExams.length === 0 ? (
          <div
            className="surface-card p-8 text-center border border-dashed text-[13.5px]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
          >
            No upcoming exams logged yet. Click <strong>Add exam</strong> above to track a test date and revision checklist.
          </div>
        ) : (
        sortedExams.map((exam) => {
          const diff = daysUntil(exam.date);
          const course = courseById.get(exam.courseId);
          const tint = course ? COURSE_TINT[course.color] : COURSE_TINT.violet;
          const doneCount = exam.topics.filter((t) => t.done).length;
          const pct =
            exam.topics.length > 0 ? Math.round((doneCount / exam.topics.length) * 100) : 0;
          const draft = topicDrafts[exam.id] ?? '';

          return (
            <div key={exam.id} className="surface-card p-5">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    {course && (
                      <span
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{ backgroundColor: tint.bg, color: tint.ink }}
                      >
                        {course.code}
                      </span>
                    )}
                    <span
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums"
                      style={{
                        backgroundColor:
                          diff <= 3 ? 'var(--tint-rose-bg)' : 'var(--tint-amber-bg)',
                        color:
                          diff <= 3 ? 'var(--tint-rose-ink)' : 'var(--tint-amber-ink)',
                      }}
                    >
                      {diff < 0 ? 'Past' : diff === 0 ? 'Today' : `In ${diff}d`}
                    </span>
                  </div>
                  <h3 className="text-[16px] font-bold tracking-[-0.015em]">{exam.title}</h3>
                  <p className="text-[12px] mt-0.5 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                    {exam.date} · {exam.time} · {exam.room}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteExam(exam.id)}
                  aria-label={`Delete ${exam.title}`}
                  className="pressable p-1.5 rounded-lg cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                </button>
              </div>

              {/* Progress bar */}
              <div className="mb-3.5">
                <div className="flex items-center justify-between text-[12px] mb-1.5 tabular-nums">
                  <span style={{ color: 'var(--ink-secondary)' }}>Revision readiness</span>
                  <span className="font-bold">
                    {doneCount}/{exam.topics.length} ({pct}%)
                  </span>
                </div>
                <div
                  className="h-2 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: tint.dot,
                    }}
                  />
                </div>
              </div>

              {/* Topics */}
              <div className="flex flex-col gap-1.5">
                {exam.topics.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => onToggleExamTopic(exam.id, topic.id)}
                    className="pressable flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-left cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <span
                      className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                      style={{
                        borderColor: topic.done ? '#1b8a5a' : 'var(--border-strong)',
                        backgroundColor: topic.done ? '#1b8a5a' : 'transparent',
                        color: '#fff',
                      }}
                    >
                      {topic.done && <Check size={10} strokeWidth={3} />}
                    </span>
                    <span
                      className={`text-[13px] font-medium ${
                        topic.done ? 'line-through opacity-55' : ''
                      }`}
                    >
                      {topic.label}
                    </span>
                  </button>
                ))}
              </div>

              {/* Add topic inline */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim()) return;
                  onAddExamTopic(exam.id, draft.trim());
                  setTopicDrafts((prev) => ({ ...prev, [exam.id]: '' }));
                }}
                className="mt-3 flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={120}
                  value={draft}
                  onChange={(e) =>
                    setTopicDrafts((prev) => ({ ...prev, [exam.id]: e.target.value }))
                  }
                  placeholder="Add revision topic..."
                  className="flex-1 text-[12.5px] px-3 py-1.5 rounded-[10px] border bg-transparent"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
                <button
                  type="submit"
                  className="pressable px-3 py-1.5 rounded-full text-[12px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  Add
                </button>
              </form>
            </div>
          );
        })
        )}
      </div>

      {/* Right: Focus Timer + Quick Study Notes */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        {/* Focus Timer */}
        <section className="surface-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <BookOpen size={16} strokeWidth={1.75} />
              <h3 className="text-[15.5px] font-bold">Focus Timer</h3>
            </div>
            <span
              className="text-[11.5px] font-bold px-2.5 py-0.5 rounded-full tabular-nums"
              style={{
                backgroundColor: 'var(--tint-lavender-bg)',
                color: 'var(--tint-lavender-ink)',
              }}
            >
              {state.focusMinutesToday}m logged today
            </span>
          </div>

          <div className="flex items-center gap-1.5 mb-4">
            {PRESETS.map((p) => {
              const active = presetMinutes === p.minutes;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => selectPreset(p.minutes)}
                  className="pressable flex-1 py-1.5 px-2 rounded-full text-[12px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? isNoir
                        ? '#d8b76a'
                        : '#7b4ce2'
                      : 'var(--bg-subtle)',
                    color: active ? (isNoir ? '#121210' : '#ffffff') : 'var(--ink-secondary)',
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div
            className="rounded-[14px] p-5 text-center mb-4"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <p className="text-[44px] font-extrabold tracking-[-0.03em] leading-none tabular-nums">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </p>
            <div
              className="h-1.5 rounded-full overflow-hidden mt-4"
              style={{ backgroundColor: 'var(--border-hairline)' }}
            >
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${progress}%`,
                  backgroundColor: isNoir ? '#d8b76a' : '#7b4ce2',
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="pressable flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-[13.5px] font-bold cursor-pointer"
              style={{
                backgroundColor: isNoir ? '#d8b76a' : '#1a1917',
                color: isNoir ? '#121210' : '#ffffff',
              }}
            >
              {running ? <Pause size={15} strokeWidth={2.25} /> : <Play size={15} strokeWidth={2.25} />}
              {running ? 'Pause' : 'Start session'}
            </button>
            <button
              type="button"
              onClick={() => selectPreset(presetMinutes)}
              aria-label="Reset timer"
              className="pressable p-2.5 rounded-full border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
            >
              <RotateCcw size={15} strokeWidth={2} />
            </button>
          </div>
        </section>

        {/* Quick Study Notes */}
        <section className="surface-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <StickyNote size={16} strokeWidth={1.75} />
            <h3 className="text-[15.5px] font-bold">Quick Study Notes</h3>
          </div>

          <div className="flex flex-col gap-2.5 mb-4">
            {state.notes.length === 0 ? (
              <p className="text-[12.5px] py-2" style={{ color: 'var(--ink-muted)' }}>
                No study notes yet. Add a quick formula or summary below.
              </p>
            ) : (
            state.notes.map((note) => {
              const course = note.courseId ? courseById.get(note.courseId) : undefined;
              const tint = course ? COURSE_TINT[course.color] : null;
              return (
                <div
                  key={note.id}
                  className="group p-3.5 rounded-[12px] border"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-[13.5px] font-bold">{note.title}</p>
                      {course && tint && (
                        <span
                          className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: tint.bg, color: tint.ink }}
                        >
                          {course.code}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      aria-label={`Delete note ${note.title}`}
                      className="pressable opacity-40 group-hover:opacity-100 p-1 cursor-pointer"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <Trash2 size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                  <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    {note.content}
                  </p>
                </div>
              );
            })
            )}
          </div>

          <form onSubmit={handleAddNoteSubmit} className="flex flex-col gap-2">
            <div className="flex gap-2">
              <input
                type="text"
                required
                maxLength={100}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="flex-1 text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <select
                value={noteCourseId}
                onChange={(e) => setNoteCourseId(e.target.value)}
                className="text-[12.5px] px-2.5 py-2 rounded-[10px] border"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--ink-primary)',
                }}
              >
                <option value="">General</option>
                {state.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={2}
              maxLength={1000}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Formula, key theorem, or lecture takeaway..."
              className="text-[12.5px] px-3 py-2 rounded-[10px] border bg-transparent resize-none"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <button
              type="submit"
              className="pressable self-start px-3.5 py-1.5 rounded-full text-[12px] font-bold cursor-pointer"
              style={{
                backgroundColor: isNoir ? '#d8b76a' : '#1a1917',
                color: isNoir ? '#121210' : '#ffffff',
              }}
            >
              Save note
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
