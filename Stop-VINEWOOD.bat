@echo off
setlocal enabledelayedexpansion
title VINEWOOD POS - Safe Shutdown

set "APP_DIR=%~dp0"
cd /d "%APP_DIR%"

echo =================================================================
echo             VINEWOOD POS - SAFE SHUTDOWN CONTROLLER
echo =================================================================
echo.

set "STOPPED=0"

:: 1. Find process listening on port 5000 (Node API Server)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /R /C:":5000 .*LISTENING"') do (
    set "PID_5000=%%a"
    if defined PID_5000 (
        echo [INFO] Stopping VINEWOOD server on port 5000 (PID: !PID_5000!)...
        taskkill /F /PID !PID_5000! >nul 2>nul
        set "STOPPED=1"
    )
)

:: 2. Check if port 3000 (Dev Vite Server) is also active
for /f "tokens=5" %%b in ('netstat -ano ^| findstr /R /C:":3000 .*LISTENING"') do (
    set "PID_3000=%%b"
    if defined PID_3000 (
        echo [INFO] Stopping auxiliary development server on port 3000 (PID: !PID_3000!)...
        taskkill /F /PID !PID_3000! >nul 2>nul
        set "STOPPED=1"
    )
)

if "!STOPPED!"=="1" (
    echo.
    echo [OK] VINEWOOD POS processes stopped safely.
    echo Database files at server\data\vinewood.sqlite remain completely safe and intact.
) else (
    echo [INFO] No running VINEWOOD POS server was detected on port 5000 or 3000.
)

echo.
echo =================================================================
echo  VINEWOOD POS is offline. To restart, run Start-VINEWOOD.bat.
echo =================================================================
echo.
timeout /t 3 /nobreak >nul
exit /b 0
