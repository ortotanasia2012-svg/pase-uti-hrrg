@echo off
title AntibioticApp Web (PWA Local)
cd /d "%~dp0"
echo Iniciando AntibioticApp Web en http://localhost:8766 ...
start "" "http://localhost:8766"
python -m http.server 8766
pause
