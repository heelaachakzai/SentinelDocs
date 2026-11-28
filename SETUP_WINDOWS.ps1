$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$envFile = Join-Path $backend '.env'
Write-Host "`nSentinelDocs - First Time Setup" -ForegroundColor Cyan
Write-Host 'This script configures local PostgreSQL and generates encryption keys.'
if (Test-Path $envFile) {
    Write-Host 'Existing backend/.env found. Keys and configuration will NOT be overwritten.' -ForegroundColor Yellow
} else {
    $db = Read-Host 'PostgreSQL database name (press Enter for sdms_fresh)'
    if ([string]::IsNullOrWhiteSpace($db)) { $db = 'sdms_fresh' }
    $dbUser = Read-Host 'PostgreSQL username (press Enter for sdms_user)'
    if ([string]::IsNullOrWhiteSpace($dbUser)) { $dbUser = 'sdms_user' }
    $securePassword = Read-Host 'PostgreSQL password (hidden)' -AsSecureString
    $password = [System.Net.NetworkCredential]::new('', $securePassword).Password
    $userEscaped = [uri]::EscapeDataString($dbUser)
    $passwordEscaped = [uri]::EscapeDataString($password)
    $dbEscaped = [uri]::EscapeDataString($db)
    $python = 'python'
    $key1 = & $python -c 'import secrets;print(secrets.token_hex(32))'
    $key2 = & $python -c 'import secrets;print(secrets.token_hex(32))'
    if ($LASTEXITCODE -ne 0) { throw 'Python is required. Install Python and retry.' }
    $lines = @(
      "DATABASE_URL=postgresql+psycopg://${userEscaped}:${passwordEscaped}@127.0.0.1:5432/${dbEscaped}",
      'FRONTEND_ORIGIN=http://localhost:5173',
      'COOKIE_SECURE=false',
      'SESSION_HOURS=8',
      'MAX_UPLOAD_MB=15',
      "MASTER_KEY_HEX=$key1",
      "AUDIT_KEY_HEX=$key2"
    )
    [System.IO.File]::WriteAllLines($envFile, $lines, [System.Text.UTF8Encoding]::new($false))
    $password = $null
    Write-Host 'Configuration created. Do not share backend/.env.' -ForegroundColor Green
}
Set-Location $backend
if (-not (Test-Path '.venv/Scripts/python.exe')) { python -m venv .venv; if ($LASTEXITCODE -ne 0) { throw 'Could not create Python virtual environment' } }
& '.\.venv\Scripts\python.exe' -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Python dependencies installation failed' }
Write-Host "`nChecking PostgreSQL connection..." -ForegroundColor Cyan
& '.\.venv\Scripts\python.exe' test_db.py
if ($LASTEXITCODE -ne 0) { Write-Host 'Check your PostgreSQL database, user, and password. See README.' -ForegroundColor Yellow }
Write-Host "`nInstalling frontend dependencies..." -ForegroundColor Cyan
Set-Location (Join-Path $root 'frontend')
npm install
if ($LASTEXITCODE -ne 0) { throw 'npm install failed. Install Node.js LTS.' }
Write-Host "`nSetup finished. Start backend and frontend using START_BACKEND.ps1 and START_FRONTEND.ps1" -ForegroundColor Green
