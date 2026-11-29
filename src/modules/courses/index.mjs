import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createUuid, safeJsonParse } from '../state/index.mjs';

const ALLOWED_COLORS = new Set(['indigo', 'violet', 'emerald', 'amber', 'rose', 'sky']);
const MAX_COURSES = 50;

export function normalizeCourse(raw, fallbackColor = 'indigo') {
  if (!raw || typeof raw !== 'object') throw new Error('Course payload must be an object.');
  const code = typeof raw.code === 'string' ? raw.code.trim().slice(0, 20) : '';
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 100) : '';
  if (!code || !name) throw new Error('Course requires non-empty code and name.');
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : createUuid(),
    code,
    name,
    instructor: typeof raw.instructor === 'string' && raw.instructor.trim() ? raw.instructor.trim().slice(0, 80) : 'TBA',
    room: typeof raw.room === 'string' && raw.room.trim() ? raw.room.trim().slice(0, 60) : 'TBA',
    schedule: typeof raw.schedule === 'string' && raw.schedule.trim() ? raw.schedule.trim().slice(0, 80) : 'Flexible',
    color: ALLOWED_COLORS.has(raw.color) ? raw.color : fallbackColor,
    credits: typeof raw.credits === 'number' && Number.isFinite(raw.credits) ? Math.min(20, Math.max(1, raw.credits)) : 3,
    currentGrade: typeof raw.currentGrade === 'number' && Number.isFinite(raw.currentGrade) ? Math.min(100, Math.max(0, raw.currentGrade)) : 85,
    targetGrade: typeof raw.targetGrade === 'number' && Number.isFinite(raw.targetGrade) ? Math.min(100, Math.max(0, raw.targetGrade)) : 90,
    completedTopics: typeof raw.completedTopics === 'number' && Number.isFinite(raw.completedTopics) ? Math.min(200, Math.max(0, raw.completedTopics)) : 0,
    totalTopics: typeof raw.totalTopics === 'number' && Number.isFinite(raw.totalTopics) ? Math.min(200, Math.max(1, raw.totalTopics)) : 10,
  };
}

export function addCourse(courses, courseInput) {
  const list = Array.isArray(courses) ? courses : [];
  if (list.length >= MAX_COURSES) throw new Error(`Course limit reached (${MAX_COURSES}).`);
  const course = normalizeCourse(courseInput);
  if (list.some((c) => c.code.toLowerCase() === course.code.toLowerCase())) {
    throw new Error(`Course with code ${course.code} already exists.`);
  }
  return { courses: [...list, course], added: course };
}

export function removeCourse(courses, idOrCode) {
  const list = Array.isArray(courses) ? courses : [];
  const key = String(idOrCode || '').trim().toLowerCase();
  const next = list.filter((c) => c.id.toLowerCase() !== key && c.code.toLowerCase() !== key);
  return { courses: next, removedCount: list.length - next.length };
}

export function importCoursesBatch(existingCourses, incomingCourses) {
  const base = Array.isArray(existingCourses) ? [...existingCourses] : [];
  const incoming = Array.isArray(incomingCourses) ? incomingCourses : [];
  const codeToId = new Map();
  const usedIds = new Set();
  for (const c of base) {
    codeToId.set(c.code.toLowerCase(), c.id);
    usedIds.add(c.id);
  }
  const idRemap = {};
  let addedCount = 0;

  for (const raw of incoming) {
    if (base.length >= MAX_COURSES) break;
    const normalized = normalizeCourse(raw);
    const codeKey = normalized.code.toLowerCase();
    const existingId = codeToId.get(codeKey);
    if (existingId) {
      idRemap[normalized.id] = existingId;
      continue;
    }
    let finalId = normalized.id;
    let suffix = 2;
    while (usedIds.has(finalId)) {
      finalId = `${normalized.id.slice(0, 72)}-${suffix++}`;
    }
    const finalCourse = finalId === normalized.id ? normalized : { ...normalized, id: finalId };
    idRemap[normalized.id] = finalCourse.id;
    codeToId.set(codeKey, finalCourse.id);
    usedIds.add(finalCourse.id);
    base.push(finalCourse);
    addedCount++;
  }

  return { courses: base, addedCount, idRemap };
}

export function run(input) {
  try {
    if (!input || typeof input !== 'object') return { ok: false, error: 'Invalid module input.' };
    switch (input.action) {
      case 'list':
        return { ok: true, data: { courses: Array.isArray(input.courses) ? input.courses : [] } };
      case 'add':
        return { ok: true, data: addCourse(input.courses, input.course) };
      case 'remove':
        return { ok: true, data: removeCourse(input.courses, input.idOrCode) };
      case 'importBatch':
        return { ok: true, data: importCoursesBatch(input.courses, input.incoming) };
      default:
        return { ok: false, error: `Unknown courses action: ${String(input.action)}` };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  const payload = raw ? safeJsonParse(raw) : { action: 'list', courses: [] };
  const result = run(payload);
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exit(result.ok ? 0 : 1);
}
