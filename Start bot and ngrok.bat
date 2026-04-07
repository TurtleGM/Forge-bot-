@echo off
cd /d "%~dp0"
start "EBCE Bot" cmd /k "cd /d %~dp0ebce-bot && npm run dev"
timeout /t 2 /nobreak > nul
start "ngrok" cmd /k "ngrok http 4000"
echo Started bot and ngrok in separate windows.
