@echo off
setlocal enabledelayedexpansion
title VINEWOOD POS - Portable Launcher

:: Get current folder dynamically
set "APP_DIR=%~dp0"
cd /d "%APP_DIR%"

echo =================================================================
echo             VINEWOOD POS - CAFE, GAMING & MERCHANDISE
echo =================================================================
echo.
echo [INFO] Application Root: %APP_DIR%

:: 1. Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not found on this computer.
    echo.
    echo Please install Node.js LTS (v18 or newer) from:
    echo https://nodejs.org/
    echo.
    echo After installing Node.js, run Setup-VINEWOOD.bat once,
    echo and then launch Start-VINEWOOD.bat again.
    echo.
    pause
    exit /b 1
)

:: 2. Check if client dist exists, if not prompt setup
if not exist "%APP_DIR%client\dist\index.html" (
    echo [WARNING] Production frontend build not detected in client\dist.
    echo [INFO] Running initial build setup now...
    call "%APP_DIR%Setup-VINEWOOD.bat"
)

:: 3. Check if server is already running on port 5000
netstat -ano | findstr /R /C:":5000 .*LISTENING" >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo [OK] VINEWOOD POS server is already running on port 5000.
) else (
    echo [INFO] Starting VINEWOOD background server on port 5000...
    start "VINEWOOD Backend Server (Port 5000)" /min cmd /c "cd /d "%APP_DIR%" && node server/src/index.js"
    
    :: Wait and poll health endpoint
    echo [INFO] Waiting for backend server initialization...
    set /a attempts=0
    :poll_loop
    set /a attempts+=1
    powershell -Command "try { $res = Invoke-WebRequest -Uri 'http://localhost:5000/api/health' -TimeoutSec 2 -UseBasicParsing; if ($res.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>nul
    if %ERRORLEVEL% equ 0 (
        echo [OK] Backend server is healthy and responding!
    ) else (
        if !attempts! geq 15 (
            echo [WARNING] Backend startup timed out. Trying to launch browser anyway...
            goto open_browser
        )
        timeout /t 1 /nobreak >nul
        goto poll_loop
    )
)

:open_browser
echo [INFO] Launching default web browser at http://localhost:5000 ...
start http://localhost:5000

echo.
echo =================================================================
echo  [SUCCESS] VINEWOOD POS is now running at:
echo          URL: http://localhost:5000
echo.
echo  To stop the application safely at any time, double-click:
echo          Stop-VINEWOOD.bat
echo =================================================================
echo.
timeout /t 5 /nobreak >nul
exit /b 0
