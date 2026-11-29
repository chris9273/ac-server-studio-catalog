@echo off
title AC Server Studio - Catalog Editor
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required to run the Catalog Editor.
  pause
  exit /b 1
)
node editor\server.mjs
pause
