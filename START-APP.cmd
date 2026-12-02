@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22.12 or newer from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
node scripts\setup.cjs
if errorlevel 1 (
  echo.
  echo Setup did not complete. Read the specific error above.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:5173 after the app starts.
echo Keep this window open. Press Ctrl+C to stop.
call npm run dev
pause
