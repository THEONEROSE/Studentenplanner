import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'StudentPlanner');

const LAUNCHER_BAT = `@echo off
title StudentPlanner — Personal Agenda & School App
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js is required to run StudentPlanner. Download it from https://nodejs.org
  pause
  exit /b 1
)

echo Starting StudentPlanner on http://127.0.0.1:4173 ...
start "" "http://127.0.0.1:4173"
node server.mjs
pause
`;

const README_TXT = `StudentPlanner — Portable Personal Agenda & School App
======================================================

How to run on any Windows PC (no npm install or node_modules needed):
1. Copy this entire "StudentPlanner" folder to a USB drive, OneDrive, or any PC.
2. Double-click "Start-StudentPlanner.bat" (requires Node.js 18+).
3. Opens automatically at http://127.0.0.1:4173 (localhost-only for security).
4. Optional: Click the Install App icon in Chrome/Edge to pin as a desktop app.

Transferring your data between PCs:
- Open the "Sync" tab -> "Export Backup (.json)" on PC 1.
- Open the "Sync" tab -> "Import Backup (.json)" on PC 2.
  (API keys are never saved in backups or localStorage.)
`;

async function pack() {
  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(path.join(OUT_DIR, 'scripts'), { recursive: true });
  await fs.mkdir(path.join(OUT_DIR, 'functions', 'api'), { recursive: true });

  await fs.cp(path.join(ROOT, 'dist'), path.join(OUT_DIR, 'dist'), { recursive: true });
  await fs.copyFile(path.join(ROOT, 'server.mjs'), path.join(OUT_DIR, 'server.mjs'));
  await fs.copyFile(
    path.join(ROOT, 'scripts', 'ics-proxy.mjs'),
    path.join(OUT_DIR, 'scripts', 'ics-proxy.mjs')
  );
  await fs.copyFile(
    path.join(ROOT, 'scripts', 'calendar-allowlist.mjs'),
    path.join(OUT_DIR, 'scripts', 'calendar-allowlist.mjs')
  );
  await fs.copyFile(
    path.join(ROOT, 'functions', 'api', 'ics-proxy.js'),
    path.join(OUT_DIR, 'functions', 'api', 'ics-proxy.js')
  );
  await fs.writeFile(path.join(OUT_DIR, 'Start-StudentPlanner.bat'), LAUNCHER_BAT, 'utf8');
  await fs.writeFile(path.join(OUT_DIR, 'README.txt'), README_TXT, 'utf8');

  // Remove legacy root launcher if present
  await fs.rm(path.join(ROOT, 'Start-Salah-HQ.bat'), { force: true });

  // Measure total compact folder size
  let totalBytes = 0;
  let fileCount = 0;
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else {
        const stat = await fs.stat(full);
        totalBytes += stat.size;
        fileCount++;
      }
    }
  }
  await walk(OUT_DIR);
  const kb = (totalBytes / 1024).toFixed(1);
  console.log(`\n  Packed compact portable folder: ${OUT_DIR}`);
  console.log(`  Files: ${fileCount} | Total size: ${kb} KB (zero node_modules!)\n`);
}

pack().catch((err) => {
  console.error(err);
  process.exit(1);
});
