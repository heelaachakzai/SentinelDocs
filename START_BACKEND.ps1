$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location (Join-Path $root 'backend')
if (-not (Test-Path '.env')) { throw 'Run SETUP_WINDOWS.ps1 first.' }
& '.\.venv\Scripts\python.exe' -m uvicorn app.main:app --reload
