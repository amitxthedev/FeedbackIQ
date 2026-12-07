<#
.SYNOPSIS
    Stop the services started by scripts\start-local.ps1.

.DESCRIPTION
    Reads .run\<service>.pid, terminates each process tree (including child Java
    or Node processes), and removes the PID file. Services that are already
    stopped are skipped.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$runDir = Join-Path $root '.run'

if (-not (Test-Path -LiteralPath $runDir)) {
    Write-Host "Nothing to stop: $runDir does not exist." -ForegroundColor DarkGray
    return
}

$pidFiles = Get-ChildItem -LiteralPath $runDir -Filter '*.pid' -ErrorAction SilentlyContinue
if (-not $pidFiles) {
    Write-Host "No running FeedbackIQ services found." -ForegroundColor DarkGray
    return
}

foreach ($pidFile in $pidFiles) {
    $name = [System.IO.Path]::GetFileNameWithoutExtension($pidFile.Name)
    $servicePid = (Get-Content -LiteralPath $pidFile.FullName -ErrorAction SilentlyContinue | Select-Object -First 1)

    if (-not $servicePid) {
        Remove-Item -LiteralPath $pidFile.FullName -Force
        continue
    }

    $process = Get-Process -Id $servicePid -ErrorAction SilentlyContinue
    if ($process) {
        Write-Host "[stop]  $name (pid $servicePid)" -ForegroundColor Yellow
        & taskkill.exe /PID $servicePid /T /F | Out-Null
    }
    else {
        Write-Host "[skip]  $name (pid $servicePid not running)" -ForegroundColor DarkGray
    }

    Remove-Item -LiteralPath $pidFile.FullName -Force -ErrorAction SilentlyContinue
}

Write-Host "FeedbackIQ local services stopped." -ForegroundColor Green
