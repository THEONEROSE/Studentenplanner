import React, { useState } from 'react';
import { GraduationCap, Minus, Plus, Trash2 } from 'lucide-react';
import { Course, CourseColor, DashboardState } from '../types';
import { COURSE_TINT } from '../utils/schedule';

interface CoursesViewProps {
  state: DashboardState;
  onUpdateCourse: (id: string, patch: Partial<Course>) => void;
  onAddCourse: (course: Omit<Course, 'id'>) => void;
  onDeleteCourse: (id: string) => void;
}

const COLORS: CourseColor[] = ['indigo', 'violet', 'emerald', 'amber', 'rose', 'sky'];

export const CoursesView: React.FC<CoursesViewProps> = ({
  state,
  onUpdateCourse,
  onAddCourse,
  onDeleteCourse,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [room, setRoom] = useState('');
  const [schedule, setSchedule] = useState('');
  const [credits, setCredits] = useState(3);
  const [color, setColor] = useState<CourseColor>('indigo');

  const totalCredits = state.courses.reduce((acc, c) => acc + c.credits, 0);
  const weightedAvg =
    totalCredits > 0
      ? (
          state.courses.reduce((acc, c) => acc + c.currentGrade * c.credits, 0) /
          totalCredits
        ).toFixed(1)
      : '—';
  const gpa4 =
    totalCredits > 0
      ? Math.min(
          4.0,
          Math.max(
            0,
            ((state.courses.reduce((acc, c) => acc + c.currentGrade * c.credits, 0) /
              totalCredits -
              55) /
              40) *
              4
          )
        ).toFixed(2)
      : '—';

  const isNoir = state.look === 'noir';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    onAddCourse({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      instructor: instructor.trim() || 'TBA',
      room: room.trim() || 'TBA',
      schedule: schedule.trim() || 'Flexible',
      color,
      credits,
      currentGrade: 90,
      targetGrade: 92,
      completedTopics: 1,
      totalTopics: 10,
    });
    setCode('');
    setName('');
    setInstructor('');
    setRoom('');
    setSchedule('');
    setShowAdd(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Semester Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          className="rounded-[16px] p-4 border"
          style={{
            backgroundColor: 'var(--tint-mint-bg)',
            borderColor: 'var(--tint-mint-border)',
          }}
        >
          <p className="text-[12px] font-semibold" style={{ color: 'var(--tint-mint-ink)' }}>
            Weighted Average
          </p>
          <p className="text-[26px] font-extrabold tracking-[-0.02em] mt-1 tabular-nums">
            {weightedAvg}%
          </p>
        </div>
        <div
          className="rounded-[16px] p-4 border"
          style={{
            backgroundColor: 'var(--tint-lavender-bg)',
            borderColor: 'var(--tint-lavender-border)',
          }}
        >
          <p className="text-[12px] font-semibold" style={{ color: 'var(--tint-lavender-ink)' }}>
            Estimated GPA
          </p>
          <p className="text-[26px] font-extrabold tracking-[-0.02em] mt-1 tabular-nums">
            {gpa4} / 4.00
          </p>
        </div>
        <div
          className="rounded-[16px] p-4 border flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--tint-amber-bg)',
            borderColor: 'var(--tint-amber-border)',
          }}
        >
          <div className="min-w-0">
            <p className="text-[12px] font-semibold" style={{ color: 'var(--tint-amber-ink)' }}>
              Active Load
            </p>
            <p className="text-[24px] font-extrabold tracking-[-0.02em] mt-1 tabular-nums whitespace-nowrap">
              {totalCredits} credits
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="pressable shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-bold cursor-pointer"
            style={{
              backgroundColor: isNoir ? '#d8b76a' : '#1b8a5a',
              color: isNoir ? '#121210' : '#ffffff',
            }}
          >
            <Plus size={14} strokeWidth={2.25} />
            {showAdd ? 'Close' : 'Add course'}
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleSubmit} className="surface-card p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <GraduationCap size={16} strokeWidth={1.75} />
            <h3 className="text-[15px] font-bold">New Course</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              maxLength={20}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (e.g., PHYS 101)"
              className="text-[13px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Course name"
              className="sm:col-span-2 text-[13px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              maxLength={80}
              value={instructor}
              onChange={(e) => setInstructor(e.target.value)}
              placeholder="Instructor"
              className="text-[13px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              maxLength={60}
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder="Room"
              className="text-[13px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="text"
              maxLength={80}
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="Schedule (e.g., Mon, Wed · 13:00)"
              className="text-[13px] px-3 py-2 rounded-[10px] border bg-transparent"
              style={{ borderColor: 'var(--border-strong)' }}
            />
            <input
              type="number"
              min={1}
              max={8}
              value={credits}
              onChange={(e) => setCredits(Number(e.target.value))}
              className="text-[13px] px-3 py-2 rounded-[10px] border bg-transparent tabular-nums"
              style={{ borderColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                Color:
              </span>
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select ${c} color`}
                  className="pressable w-6 h-6 rounded-full cursor-pointer"
                  style={{
                    backgroundColor: COURSE_TINT[c].dot,
                    outline: color === c ? '2px solid var(--ink-primary)' : 'none',
                    outlineOffset: '2px',
                  }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="pressable px-4 py-2 rounded-full text-[13px] font-bold cursor-pointer"
              style={{
                backgroundColor: isNoir ? '#d8b76a' : '#1a1917',
                color: isNoir ? '#121210' : '#ffffff',
              }}
            >
              Save course
            </button>
          </div>
        </form>
      )}

      {/* Course Cards */}
      {state.courses.length === 0 ? (
        <div
          className="surface-card p-8 text-center border border-dashed text-[13.5px]"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
        >
          No courses added yet. Click <strong>Add course</strong> above to add your classes and track your grades.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.courses.map((course) => {
          const tint = COURSE_TINT[course.color];
          const pct = Math.round((course.completedTopics / Math.max(course.totalTopics, 1)) * 100);
          const openTasks = state.tasks.filter(
            (t) => t.courseId === course.id && !t.done
          ).length;

          return (
            <div key={course.id} className="surface-card p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="text-[11.5px] font-bold px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: tint.bg, color: tint.ink }}
                    >
                      {course.code}
                    </span>
                    <span className="text-[12px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {course.credits} credits · {openTasks} open task{openTasks === 1 ? '' : 's'}
                    </span>
                  </div>
                  <h3 className="text-[16.5px] font-bold tracking-[-0.015em]">
                    {course.name}
                  </h3>
                  <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                    {course.instructor} · {course.room} · {course.schedule}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCourse(course.id)}
                  aria-label={`Remove ${course.name}`}
                  className="pressable p-1.5 rounded-lg cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                </button>
              </div>

              {/* Grade & Syllabus Controls */}
              <div className="grid grid-cols-2 gap-3">
                <div
                  className="rounded-[12px] p-3"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                    Current grade
                  </p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[20px] font-extrabold tabular-nums">
                      {course.currentGrade}%
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Decrease grade"
                        onClick={() =>
                          onUpdateCourse(course.id, {
                            currentGrade: Math.max(0, course.currentGrade - 1),
                          })
                        }
                        className="pressable w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Minus size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Increase grade"
                        onClick={() =>
                          onUpdateCourse(course.id, {
                            currentGrade: Math.min(100, course.currentGrade + 1),
                          })
                        }
                        className="pressable w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  className="rounded-[12px] p-3"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                    Syllabus progress
                  </p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[20px] font-extrabold tabular-nums">
                      {course.completedTopics}/{course.totalTopics}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Decrease completed topics"
                        onClick={() =>
                          onUpdateCourse(course.id, {
                            completedTopics: Math.max(0, course.completedTopics - 1),
                          })
                        }
                        className="pressable w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Minus size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Increase completed topics"
                        onClick={() =>
                          onUpdateCourse(course.id, {
                            completedTopics: Math.min(
                              course.totalTopics,
                              course.completedTopics + 1
                            ),
                          })
                        }
                        className="pressable w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="h-2 rounded-full overflow-hidden"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{ width: `${pct}%`, backgroundColor: tint.dot }}
                />
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
};
