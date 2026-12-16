@echo off
setlocal
title Medieval Days LAN
cd /d "%~dp0" || goto failed
where node >nul 2>nul || goto neednode
if exist "node_modules\ws\index.js" goto launch
echo Preparing LAN play for the first time...
call npm install --omit=dev --ignore-scripts --no-save --no-audit --no-fund || goto failed
:launch
node server.js --lan --open
if errorlevel 1 goto failed
exit /b 0

:neednode
echo Install Node.js LTS from https://nodejs.org/ and reopen Start LAN.cmd.
pause
exit /b 1
:failed
echo Could not start LAN. Check the message above.
pause
exit /b 1
