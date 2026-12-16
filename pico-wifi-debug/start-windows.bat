@echo off
title PICO Space Pro — Wireless ADB & 30W Dev Hub (:8780)
cd /d "%~dp0"
echo Starting PICO Wireless ADB Hub on http://localhost:8780 ...
start "" "http://localhost:8780"
node src/server.mjs
pause
