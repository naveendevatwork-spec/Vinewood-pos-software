<#
.SYNOPSIS
VINEWOOD POS & Entertainment Management System - Portable Launcher
.DESCRIPTION
Starts the unified VINEWOOD server and opens the browser automatically.
Safe for any directory location on Windows.
#>

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -Path $ScriptDir

Write-Host "========================================================" -ForegroundColor DarkRed
Write-Host " VINEWOOD — Complete Billing & Entertainment Management" -ForegroundColor Red
Write-Host "========================================================" -ForegroundColor DarkRed
Write-Host ""

# Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Please download and install Node.js (v18+) from https://nodejs.org/" -ForegroundColor Yellow
    Read-Host "Press Enter to exit..."
    Exit 1
}

# Install dependencies if missing
if (-not (Test-Path "$ScriptDir\server\node_modules")) {
    Write-Host "[SETUP] Installing server dependencies..." -ForegroundColor Cyan
    Set-Location "$ScriptDir\server"
    npm install
    Set-Location $ScriptDir
}

if (-not (Test-Path "$ScriptDir\client\node_modules")) {
    Write-Host "[SETUP] Installing client dependencies..." -ForegroundColor Cyan
    Set-Location "$ScriptDir\client"
    npm install
    Set-Location $ScriptDir
}

# Ensure client dist exists
if (-not (Test-Path "$ScriptDir\client\dist\index.html")) {
    Write-Host "[BUILD] Compiling frontend assets..." -ForegroundColor Cyan
    Set-Location "$ScriptDir\client"
    npm run build
    Set-Location $ScriptDir
}

Write-Host ""
Write-Host "[STARTING] Launching VINEWOOD POS on http://localhost:5000" -ForegroundColor Green
Write-Host "[INFO] Database: server\data\vinewood.sqlite (All data preserved)" -ForegroundColor DarkGray
Write-Host "[INFO] Press Ctrl+C in this console to shut down." -ForegroundColor DarkGray
Write-Host ""

# Open browser in background after short delay
Start-Process -FilePath "powershell" -ArgumentList "-NoProfile -Command `"Start-Sleep -Seconds 2; Start-Process 'http://localhost:5000'`"" -WindowStyle Hidden

# Launch server
& node "$ScriptDir\server\src\index.js"
