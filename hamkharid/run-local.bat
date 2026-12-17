@echo off
REM Windows: double-click. First run installs and prepares everything; later runs just start the site.
chcp 65001 >nul 2>&1
if not exist .env.local (
  call npm run setup:local
  if errorlevel 1 pause & exit /b 1
)
start "" http://localhost:3000
call npm run dev
