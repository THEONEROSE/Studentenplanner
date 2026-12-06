import assert from 'node:assert/strict';
import test from 'node:test';
import { localBrief } from '../src/core/brief.ts';
import { en } from '../src/core/i18n/en.ts';
import { nl } from '../src/core/i18n/nl.ts';
import { normalizeFeedUrl } from '../src/core/mytimetable.ts';
import { importBackup, seedState } from '../src/core/state.ts';
import { phaseOf, studyPlan } from '../src/core/study.ts';
import { relativeDay } from '../src/core/time.ts';
import type { Exam, State } from '../src/core/types.ts';

const NOW = new Date('2026-12-07T12:00:00');
const topics = (...labels: string[]) => labels.map((label, i) => ({ id: String(i), label, done: false }));
const exam = (date: string, labels: string[]): Exam => ({ id: 'x', title: 'Statistics', date, time: '09:00', room: '', topics: topics(...labels) });

test('study plan: spreads open topics so the last day is free for review', () => {
  const plan = studyPlan(exam('2026-12-12', ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7']), NOW);
  assert.deepEqual([plan.daysLeft, plan.phase, plan.perDay, plan.today], [5, 'practice', 2, ['H1', 'H2']]);
  assert.equal(plan.minutes, 80);
  const tomorrow = studyPlan(exam('2026-12-08', ['H1', 'H2', 'H3']), NOW);
  assert.deepEqual([tomorrow.phase, tomorrow.today.length, tomorrow.minutes], ['final', 3, 120]);
  assert.deepEqual(studyPlan(exam('2026-12-01', ['H1']), NOW).today, []);
  assert.deepEqual([phaseOf(-1), phaseOf(0), phaseOf(2), phaseOf(7), phaseOf(8)], ['past', 'examDay', 'final', 'practice', 'learn']);
});

test('i18n: the Dutch brief has no English labels and names today\'s topics', () => {
  const s: State = { ...seedState(), lang: 'nl', userName: 'Sam', exams: [exam('2026-12-12', ['H1', 'H2', 'H3'])] };
  const text = localBrief(s, NOW);
  assert.match(text, /Dagoverzicht voor Sam/);
  assert.match(text, /Herhaal vandaag:\*\* H1/);
  assert.match(text, /Tip:\*\* /);
  assert.doesNotMatch(text, /Schedule|Clash|Top tasks|Next exam|none/);
  assert.equal(relativeDay('2026-12-08', NOW, 'nl'), 'Morgen');
});

test('i18n: core errors follow the chosen language', () => {
  const r = normalizeFeedUrl('https://rooster.uva.nl/', 'uva', 'nl');
  assert.equal(r.ok ? '' : r.error, nl.errors.linkWebsite);
  assert.deepEqual(importBackup('{nope', 'nl'), { ok: false, error: nl.errors.backupJson });
});

/** Words that are spelled the same in both languages, and product names. */
const SAME_IN_BOTH = new Set(['Agenda', 'Focus', 'Deadline', 'Open', 'Indigo', 'Student', 'Code', 'Canvas', 'MyTimetable', 'Outlook', 'Model']);

test('i18n: no Dutch string is left in English', () => {
  const leftovers: string[] = [];
  const walk = (a: unknown, b: unknown, path: string) => {
    if (typeof a === 'string') {
      if (a === b && !SAME_IN_BOTH.has(a)) leftovers.push(`${path}: ${a}`);
      return;
    }
    if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return;
    for (const key of Object.keys(a)) walk(Reflect.get(a, key), Reflect.get(b, key), `${path}.${key}`);
  };
  walk(en, nl, 'nl');
  assert.deepEqual(leftovers, []);
});
