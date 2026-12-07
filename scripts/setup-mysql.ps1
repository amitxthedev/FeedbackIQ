# FeedbackIQ - one-time MySQL setup.
#
# Creates the application database and user so the backend can run with
# SPRING_PROFILES_ACTIVE=mysql. The MySQL root password is read with a secure
# prompt and is never written to disk or printed.
#
# Usage (from the repository root):
#   powershell -ExecutionPolicy Bypass -File scripts\setup-mysql.ps1

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $repoRoot '.env'
if (-not (Test-Path $envPath)) {
    throw "Could not find .env at $envPath"
}

$envLines = Get-Content $envPath
function Get-EnvValue([string]$key, [string]$fallback) {
    $match = $envLines | Where-Object { $_ -match "^$key=" } | Select-Object -First 1
    if (-not $match) { return $fallback }
    $value = $match.Substring($key.Length + 1).Trim()
    if ([string]::IsNullOrWhiteSpace($value)) { return $fallback }
    return $value
}

$dbHost = Get-EnvValue 'MYSQL_HOST' 'localhost'
$dbPort = Get-EnvValue 'MYSQL_PORT' '3306'
$dbName = Get-EnvValue 'MYSQL_DATABASE' 'feedbackiq'
$dbUser = Get-EnvValue 'MYSQL_USER' 'feedbackiq'
$dbPass = Get-EnvValue 'MYSQL_PASSWORD' ''

if ([string]::IsNullOrWhiteSpace($dbPass)) {
    throw "MYSQL_PASSWORD is empty in .env; set it before running this script."
}

$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
if (-not (Test-Path $mysql)) {
    $mysql = (Get-Command mysql.exe -ErrorAction SilentlyContinue).Source
}
if (-not $mysql) {
    throw "mysql.exe was not found. Add the MySQL bin directory to PATH or install the MySQL client."
}

Write-Host "Setting up MySQL database '$dbName' and user '$dbUser' on ${dbHost}:${dbPort}" -ForegroundColor Cyan
$secureRoot = Read-Host -Prompt "Enter the MySQL root password" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureRoot)
try {
    $rootPass = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

$escapedPass = $dbPass.Replace("'", "''")
$sql = @"
CREATE DATABASE IF NOT EXISTS ``$dbName`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$dbUser'@'localhost' IDENTIFIED BY '$escapedPass';
ALTER USER '$dbUser'@'localhost' IDENTIFIED BY '$escapedPass';
CREATE USER IF NOT EXISTS '$dbUser'@'127.0.0.1' IDENTIFIED BY '$escapedPass';
ALTER USER '$dbUser'@'127.0.0.1' IDENTIFIED BY '$escapedPass';
GRANT ALL PRIVILEGES ON ``$dbName``.* TO '$dbUser'@'localhost';
GRANT ALL PRIVILEGES ON ``$dbName``.* TO '$dbUser'@'127.0.0.1';
FLUSH PRIVILEGES;
"@

$env:MYSQL_PWD = $rootPass
try {
    $sql | & $mysql -u root -h $dbHost -P $dbPort 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Root connection or setup SQL failed (exit $LASTEXITCODE)."
    }
} finally {
    Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue
}

$env:MYSQL_PWD = $dbPass
try {
    $check = & $mysql -u $dbUser -h $dbHost -P $dbPort -D $dbName -e "SELECT DATABASE() AS db, CURRENT_USER() AS user;" 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Created the user but the application login still fails: $check"
    }
    Write-Host "MySQL setup complete." -ForegroundColor Green
    $check
} finally {
    Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "To use MySQL, set SPRING_PROFILES_ACTIVE=mysql in .env and restart the backend." -ForegroundColor Yellow
