@echo off
chcp 65001 >nul
REM Lance Firefox avec l'extension chargee, sans passer par about:debugging.
setlocal
cd /d "%~dp0"
if not exist "dist\firefox\manifest.json" (
    echo Construction des paquets...
    powershell -NoProfile -ExecutionPolicy Bypass -File "tools\build.ps1"
)
echo.
echo Firefox va s'ouvrir avec l'extension chargee.
echo Cliquez sur l'icone All-Inclusive, puis onglet "Lecture adaptee".
echo Fermez Firefox pour terminer.
echo.
call npx --yes web-ext run --source-dir "dist\firefox" --start-url "https://fr.wikipedia.org/wiki/Dyslexie"
echo.
pause
