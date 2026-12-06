import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runCli } from '../cli/studentplanner.ts';
import { robotsTxt, resolveSiteUrl, sitemapXml } from '../scripts/seo-plugin.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-cli-'));
const store = path.join(dir, 'store.json');
const cli = async (...args: string[]) => (await runCli(['--store', store, '--now', '2026-12-07', ...args])).output;
const json = async (...args: string[]): Promise<unknown> => JSON.parse(await cli('--json', ...args));

test('cli: full flow against a store file', async () => {
  await cli('init');
  assert.match(await cli('course', 'add', '--code', 'ENG101', '--name', 'English'), /Added course ENG101/);
  await assert.rejects(cli('course', 'add', '--code', 'eng101', '--name', 'Again'), /already exists/);
  await cli('agenda', 'add', '--title', 'Lecture', '--date', '2026-12-07', '--start', '08:00', '--end', '19:30');
  await cli('agenda', 'add', '--title', 'Overlap', '--date', '2026-12-07', '--start', '10:00');
  assert.match(await cli('agenda', 'clashes'), /Lecture <-> Overlap/);
  const added = await json('task', 'add', '--title', 'Essay', '--due', '2026-12-08', '--lock');
  const id = typeof added === 'object' && added !== null && 'added' in added ? (added.added as { id: string }).id : '';
  assert.match(await cli('task', 'schedule', id), /Scheduled "Essay" on 2026-12-08 08:30-09:30/);
  assert.match(await cli('task', 'toggle', id), /done=true/);
  assert.match(await cli('status'), /Courses: 1 \| Events: 3 \(1 clashes\) \| Tasks: 0 open \/ 1 done/);
  assert.match(await cli('brief'), /Schedule \(2 today\)/);
  await assert.rejects(cli('agenda', 'add', '--title', 'x'), /needs --title, --date/);
  await assert.rejects(cli('nope'), /Unknown command/);
});

test('cli: imports a MyTimetable file and round-trips a backup', async () => {
  await cli('init');
  const file = path.join(dir, 'feed.ics');
  fs.writeFileSync(file, 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:20261208T090000\r\nSUMMARY:Practicum\r\nEND:VEVENT\r\nEND:VCALENDAR');
  assert.deepEqual(await json('import', 'mytimetable', file), { events: 1, courses: 0, tasks: 0, skipped: 0 });
  assert.match(await cli('import', 'mytimetable', file), /Imported 1 mytimetable event/);
  assert.match(await cli('agenda', 'list'), /2026-12-08 09:00-10:00 Practicum/);
  const backup = path.join(dir, 'backup.json');
  await cli('backup', 'export', backup);
  await cli('init');
  assert.match(await cli('backup', 'import', backup), /1 events/);
  assert.match(await cli('mytimetable', 'check', 'webcal://mytimetable.hva.nl/ical?t=1'), /rooster\.hva\.nl/);
  await assert.rejects(cli('import', 'icloud', file), /Unknown import source/);
});

test('cli: runs as a standalone Node script', () => {
  const out = execFileSync(process.execPath, ['cli/studentplanner.ts', '--store', store, 'mytimetable', 'universities'], { encoding: 'utf8' });
  assert.match(out, /uva {6}University of Amsterdam/);
});

test('seo plugin: absolute URLs in robots.txt and sitemap.xml', () => {
  assert.equal(resolveSiteUrl('https://example.org/app/'), 'https://example.org/app');
  assert.throws(() => resolveSiteUrl('ftp://example.org'));
  assert.match(robotsTxt('https://x.dev'), /Sitemap: https:\/\/x\.dev\/sitemap\.xml/);
  const sitemap = sitemapXml('https://x.dev', '2026-12-07');
  assert.match(sitemap, /<loc>https:\/\/x\.dev\/nl\/<\/loc><lastmod>2026-12-07<\/lastmod>/);
  assert.match(sitemap, /hreflang="en" href="https:\/\/x\.dev\/en\/"/);
});
