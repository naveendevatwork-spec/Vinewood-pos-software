@echo off
setlocal enabledelayedexpansion
title VINEWOOD POS - One-Time Setup & Build

set "APP_DIR=%~dp0"
cd /d "%APP_DIR%"

echo =================================================================
echo             VINEWOOD POS - INITIAL PC SETUP & BUILD
echo =================================================================
echo.
echo [INFO] Setting up VINEWOOD POS in: %APP_DIR%
echo.

:: 1. Verify Node.js
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not found.
    echo Please install Node.js LTS (v18 or newer) from:
    echo https://nodejs.org/
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js detected: !NODE_VER!

:: 2. Install Server Dependencies
echo.
echo [1/3] Installing Server Dependencies...
cd /d "%APP_DIR%server"
if exist "package.json" (
    call npm install --no-audit --prefer-offline
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Failed to install server dependencies.
        pause
        exit /b 1
    )
)
echo [OK] Server dependencies verified.

:: 3. Install Client Dependencies
echo.
echo [2/3] Installing Client Dependencies...
cd /d "%APP_DIR%client"
if exist "package.json" (
    call npm install --no-audit --prefer-offline
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Failed to install client dependencies.
        pause
        exit /b 1
    )
)
echo [OK] Client dependencies verified.

:: 4. Build Production Frontend Bundle
echo.
echo [3/3] Building Production Frontend Application...
cd /d "%APP_DIR%client"
call npm run build
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Frontend build failed.
    pause
    exit /b 1
)
echo [OK] Production client build completed successfully.

:: 5. Ensure database data and backup directories exist
cd /d "%APP_DIR%"
if not exist "server\data" mkdir "server\data"
if not exist "server\data\backups" mkdir "server\data\backups"

echo.
echo =================================================================
echo  [SUCCESS] VINEWOOD POS Setup Completed!
echo.
echo  You can now start the application at any time by double-clicking:
echo          Start-VINEWOOD.bat
echo =================================================================
echo.
pause
exit /b 0
