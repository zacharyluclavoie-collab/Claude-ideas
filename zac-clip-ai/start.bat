@echo off
title ZAC CLIP AI
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (echo Run setup.bat first. & pause & exit /b 1)
start "" /min cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:8420"
".venv\Scripts\python.exe" -m zacclip start
pause
