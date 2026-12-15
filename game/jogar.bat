@echo off
title MAD EARTH GRAND PRIX
cd /d "%~dp0"
echo Iniciando MAD EARTH em http://127.0.0.1:5178 ...
start "" http://127.0.0.1:5178
node serve.mjs
pause
