@echo off
setlocal
title Medieval Days LAN
rem Medieval Days LAN server for Windows: double-click it.
rem Uses Node.js 18 or newer if this computer has it. Otherwise the first start downloads the
rem current Node.js 24 LTS from nodejs.org into .runtime\node in this folder, checked against the
rem SHA-256 sums nodejs.org publishes (scripts\lan\get-node.ps1), and uses that copy from then on.
rem Nothing is installed elsewhere: deleting the folder removes everything.
rem No ( ) blocks below: a folder name with brackets in it would break them.
cd /d "%~dp0" || goto failed
set "NODE="
call :usable node && set "NODE=node"
if not defined NODE call :usable "%~dp0.runtime\node\node.exe" && set "NODE=%~dp0.runtime\node\node.exe"
if defined NODE goto launch
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\lan\get-node.ps1" -Root "%~dp0." || goto failed
call :usable "%~dp0.runtime\node\node.exe" || goto failed
set "NODE=%~dp0.runtime\node\node.exe"

:launch
"%NODE%" server.js --lan --open
if errorlevel 1 goto failed
exit /b 0

:usable
rem Does %1 run as Node.js 18 or newer? "call" keeps cmd from stripping the quotes round a path.
set "MAJOR="
for /f "tokens=1 delims=." %%v in ('call %1 -p process.versions.node 2^>nul') do set "MAJOR=%%v"
if not defined MAJOR exit /b 1
if %MAJOR% GEQ 18 exit /b 0
exit /b 1

:failed
echo.
echo Could not start LAN. Check the message above.
pause
exit /b 1
