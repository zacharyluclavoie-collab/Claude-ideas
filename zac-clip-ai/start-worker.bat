@echo off
title ZAC CLIP AI worker
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (echo Run setup.bat first. & pause & exit /b 1)
rem Finds the main computer by itself. If it cannot, run: start-worker.bat --server http://ADDRESS:8420
".venv\Scripts\python.exe" -m zacclip worker %*
pause
