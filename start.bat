@echo off
cd /d "%~dp0"
start "" http://localhost:4600
node serve.mjs
pause
