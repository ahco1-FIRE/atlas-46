@echo off
title ATLAS Home Base setup
if not exist "%~dp0keeper.ps1" (
  echo Take both files out of the zip first: right-click the zip, Extract All. Then run this again.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0keeper.ps1" -Mode Setup
echo.
pause
