@echo off
chcp 65001 >nul
REM Lance Chrome avec l'extension chargee, sans passer par chrome://extensions.
setlocal
cd /d "%~dp0"
if not exist "dist\chrome\manifest.json" (
    echo Construction des paquets...
    powershell -NoProfile -ExecutionPolicy Bypass -File "tools\build.ps1"
)
node tools\dev\lancer-chrome.mjs
echo.
pause
