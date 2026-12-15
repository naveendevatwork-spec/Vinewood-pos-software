@echo off
setlocal enabledelayedexpansion
title VINEWOOD POS & Entertainment Management System

echo ========================================================
echo  VINEWOOD — Complete Billing & Entertainment Management
echo ========================================================
echo.

:: Get current directory with trailing backslash
set "ROOT_DIR=%~dp0"
cd /d "%ROOT_DIR%"

:: Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not found in PATH.
    echo Please install Node.js from https://nodejs.org/ (v18+ recommended).
    pause
    exit /b 1
)

:: Check server node_modules
if not exist "%ROOT_DIR%server\node_modules" (
    echo [SETUP] Installing server dependencies...
    cd /d "%ROOT_DIR%server"
    call npm install
    cd /d "%ROOT_DIR%"
)

:: Check client node_modules
if not exist "%ROOT_DIR%client\node_modules" (
    echo [SETUP] Installing client dependencies...
    cd /d "%ROOT_DIR%client"
    call npm install
    cd /d "%ROOT_DIR%"
)

:: Ensure client build exists
if not exist "%ROOT_DIR%client\dist\index.html" (
    echo [BUILD] Building production frontend assets...
    cd /d "%ROOT_DIR%client"
    call npm run build
    cd /d "%ROOT_DIR%"
)

echo.
echo [STARTING] Launching VINEWOOD POS Server on http://localhost:5000...
echo [INFO] Data persistence directory: server\data\vinewood.sqlite
echo [INFO] Press Ctrl+C at any time to shut down gracefully.
echo.

:: Launch default browser after 2 seconds in background
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5000"

:: Start Node Express server (serves both API & built UI)
node "%ROOT_DIR%server\src\index.js"

pause
