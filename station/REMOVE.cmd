@echo off
title Remove ATLAS Home Base helper
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0keeper.ps1" -Mode Remove
echo.
pause
