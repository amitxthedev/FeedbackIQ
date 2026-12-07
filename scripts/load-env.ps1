<#
.SYNOPSIS
    Load a .env file into the current PowerShell process environment.

.DESCRIPTION
    Reads KEY=VALUE lines from a .env file and sets them as process-scoped
    environment variables. Comment lines (#) and blank lines are ignored.
    Optional single or double quotes around values are stripped, and a leading
    "export " prefix is accepted.

    Dot-source this script so the variables remain available in your session:

        . .\scripts\load-env.ps1

    Running it directly also works for a one-off check, but the variables only
    live for that child PowerShell process.

.PARAMETER Path
    Path to the .env file. Defaults to <repo>\.env.
#>
[CmdletBinding()]
param(
    [string]$Path = (Join-Path (Split-Path -Parent $PSScriptRoot) '.env')
)

$resolved = [System.IO.Path]::GetFullPath($Path)

if (-not (Test-Path -LiteralPath $resolved)) {
    Write-Warning "No .env file found at $resolved. Copy .env.example to .env first."
    return
}

$loaded = 0
$skipped = 0

foreach ($rawLine in Get-Content -LiteralPath $resolved) {
    $line = $rawLine.Trim()

    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    if ($line.StartsWith('#')) { continue }

    if ($line -match '^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
        $name = $Matches[1]
        $value = $Matches[2].Trim()

        if ($value.Length -ge 2) {
            $first = $value.Substring(0, 1)
            $last = $value.Substring($value.Length - 1, 1)
            if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
                $value = $value.Substring(1, $value.Length - 2)
            }
        }

        [Environment]::SetEnvironmentVariable($name, $value, 'Process')
        $loaded++
    }
    else {
        $skipped++
        Write-Warning "Ignoring malformed line in $resolved`: $rawLine"
    }
}

Write-Host "Loaded $loaded environment variable(s) from $resolved" -ForegroundColor Green
if ($skipped -gt 0) {
    Write-Host "Skipped $skipped malformed line(s)." -ForegroundColor Yellow
}
