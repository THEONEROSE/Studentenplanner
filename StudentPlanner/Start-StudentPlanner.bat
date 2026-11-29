@echo off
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
