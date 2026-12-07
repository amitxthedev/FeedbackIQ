<#
.SYNOPSIS
    Run the FeedbackIQ Playwright end-to-end and responsive smoke test.

.DESCRIPTION
    Wrapper around scripts\playwright_e2e.py. It verifies that Python and the
    Playwright package are available, then runs the suite from the repository
    root. The backend, ML service and frontend must already be running
    (scripts\start-local.ps1).

.PARAMETER BaseUrl
    Frontend URL. Defaults to FEEDBACKIQ_BASE_URL or http://localhost:5173.

.PARAMETER Email
    Login e-mail. Defaults to FEEDBACKIQ_EMAIL or admin@feedbackiq.local.

.PARAMETER Password
    Login password. Defaults to FEEDBACKIQ_PASSWORD or Admin@12345.

.PARAMETER ProductId
    Product to audit. Defaults to FEEDBACKIQ_PRODUCT_ID or 1.

.PARAMETER ProductName
    Expected product heading. Defaults to FEEDBACKIQ_PRODUCT_NAME or
    "Nimbus Notes (Demo)".

.EXAMPLE
    scripts\run-playwright.ps1
#>
[CmdletBinding()]
param(
    [string]$BaseUrl,
    [string]$Email,
    [string]$Password,
    [string]$ProductId,
    [string]$ProductName
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    $python = Get-Command python -ErrorAction SilentlyContinue
    if (-not $python) { throw 'Python 3.10+ is required on PATH.' }

    & $python.Source -c "import playwright" 2>$null
    if ($LASTEXITCODE -ne 0) {
        throw 'Python Playwright is not installed. Run: pip install playwright; playwright install chromium'
    }

    if ($BaseUrl) { $env:FEEDBACKIQ_BASE_URL = $BaseUrl }
    if ($Email) { $env:FEEDBACKIQ_EMAIL = $Email }
    if ($Password) { $env:FEEDBACKIQ_PASSWORD = $Password }
    if ($ProductId) { $env:FEEDBACKIQ_PRODUCT_ID = $ProductId }
    if ($ProductName) { $env:FEEDBACKIQ_PRODUCT_NAME = $ProductName }

    & $python.Source 'scripts\playwright_e2e.py'
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
