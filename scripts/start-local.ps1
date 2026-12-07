<#
.SYNOPSIS
    Start FeedbackIQ natively (no Docker): ML service, Spring Boot backend and
    Vite frontend, using configuration from the repo-root .env file.

.DESCRIPTION
    Services are launched as detached background processes. Standard output and
    error are written to logs\<service>.out.log / .err.log, and process IDs are
    stored in .run\<service>.pid so scripts\stop-local.ps1 can stop them cleanly.

    Prerequisites: Java 17+, Maven (or a built backend jar), Node.js 18+ and
    Python 3.10+.

.PARAMETER NoMl
    Do not start the Python ML service. The backend will use RULE_BASELINE.

.PARAMETER NoBackend
    Do not start the Spring Boot backend.

.PARAMETER NoFrontend
    Do not start the Vite dev server.

.PARAMETER SkipDeps
    Skip first-run dependency installation for the ML service and frontend.

.PARAMETER TimeoutSeconds
    How long to wait for each service to answer its health check.
#>
[CmdletBinding()]
param(
    [switch]$NoMl,
    [switch]$NoBackend,
    [switch]$NoFrontend,
    [switch]$SkipDeps,
    [int]$TimeoutSeconds = 360
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$runDir = Join-Path $root '.run'
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Path $runDir, $logDir -Force | Out-Null

$envFile = Join-Path $root '.env'
if (-not (Test-Path -LiteralPath $envFile)) {
    Write-Host "No .env found; creating one from .env.example" -ForegroundColor Yellow
    Copy-Item -LiteralPath (Join-Path $root '.env.example') -Destination $envFile
}
. (Join-Path $PSScriptRoot 'load-env.ps1') -Path $envFile

$backendPort = if ($env:SERVER_PORT) { [int]$env:SERVER_PORT } else { 8080 }
$mlPort = if ($env:ML_PORT) { [int]$env:ML_PORT } else { 8000 }
$frontendPort = if ($env:FRONTEND_PORT) { [int]$env:FRONTEND_PORT } else { 5173 }

function Resolve-Executable {
    param([string[]]$Candidates)

    foreach ($candidate in $Candidates) {
        $command = Get-Command $candidate -ErrorAction SilentlyContinue
        if ($command) { return $command.Source }
    }
    return $null
}

function Test-PythonDeps {
    param([string]$Python)

    if (-not $Python) { return $false }

    try {
        $previousPreference = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        & $Python -c "import fastapi, uvicorn, sklearn" *> $null
        return ($LASTEXITCODE -eq 0)
    }
    catch {
        return $false
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
}

function Start-LocalProcess {
    param(
        [string]$Name,
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$WorkingDirectory
    )

    $pidFile = Join-Path $runDir "$Name.pid"
    if (Test-Path -LiteralPath $pidFile) {
        $existing = Get-Content -LiteralPath $pidFile -ErrorAction SilentlyContinue
        if ($existing) {
            $proc = Get-Process -Id $existing -ErrorAction SilentlyContinue
            if ($proc) {
                Write-Host "[skip]  $Name already running (pid $existing)" -ForegroundColor DarkGray
                return $proc
            }
        }
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
    }

    $stdout = Join-Path $logDir "$Name.out.log"
    $stderr = Join-Path $logDir "$Name.err.log"

    $proc = Start-Process -FilePath $FilePath `
        -ArgumentList $Arguments `
        -WorkingDirectory $WorkingDirectory `
        -RedirectStandardOutput $stdout `
        -RedirectStandardError $stderr `
        -WindowStyle Hidden `
        -PassThru

    Set-Content -LiteralPath $pidFile -Value $proc.Id
    Write-Host ("[start] {0,-8} pid {1}  (logs: logs\{0}.out.log)" -f $Name, $proc.Id) -ForegroundColor Cyan
    return $proc
}

function Wait-Http {
    param(
        [string]$Name,
        [string]$Url,
        [int]$Timeout = 180
    )

    $deadline = (Get-Date).AddSeconds($Timeout)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
            if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400) {
                Write-Host "[ready] $Name -> $Url" -ForegroundColor Green
                return $true
            }
        }
        catch {
            # Service not up yet; keep waiting.
        }
        Start-Sleep -Seconds 2
    }

    Write-Warning "[timeout] $Name did not answer $Url within $Timeout seconds. Check logs\$Name.*.log"
    return $false
}

Write-Host "FeedbackIQ local stack (no Docker)" -ForegroundColor White
Write-Host "Repo: $root"
Write-Host ""

$mlProcess = $null
$backendProcess = $null
$frontendProcess = $null

if (-not $NoMl) {
    $mlDir = Join-Path $root 'ml-service'
    $venvPython = Join-Path $mlDir '.venv\Scripts\python.exe'
    $systemPython = Resolve-Executable @('python', 'py')
    $mlPython = $null

    # Reuse an interpreter that already has the dependencies. This avoids a slow
    # first-run install (especially on OneDrive/antivirus-scanned folders).
    if ((Test-Path -LiteralPath $venvPython) -and (Test-PythonDeps $venvPython)) {
        $mlPython = $venvPython
    }
    elseif (Test-PythonDeps $systemPython) {
        $mlPython = $systemPython
        Write-Host "[info]  Using system Python (ML dependencies already installed)" -ForegroundColor DarkGray
    }

    if (-not $mlPython) {
        if (-not $systemPython) {
            throw "Python 3.10+ is required for the ML service. Install Python or run with -NoMl."
        }

        if (-not $SkipDeps) {
            if (-not (Test-Path -LiteralPath $venvPython)) {
                Write-Host "[setup] Creating ml-service virtual environment" -ForegroundColor Yellow
                & $systemPython -m venv (Join-Path $mlDir '.venv')
                if ($LASTEXITCODE -ne 0) { throw "Failed to create the ML virtual environment." }
            }
            Write-Host "[setup] Installing ML dependencies (this can take a few minutes)" -ForegroundColor Yellow
            & $venvPython -m pip install --quiet --disable-pip-version-check -r (Join-Path $mlDir 'requirements.txt')
            if ($LASTEXITCODE -ne 0) { throw "Failed to install ML dependencies. Re-run with -SkipDeps only if they are already available." }
        }

        $mlPython = $venvPython
    }

    $mlProcess = Start-LocalProcess -Name 'ml' -FilePath $mlPython `
        -Arguments @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$mlPort") `
        -WorkingDirectory $mlDir
}

if (-not $NoBackend) {
    $backendDir = Join-Path $root 'backend'
    $maven = Resolve-Executable @('mvn.cmd', 'mvn', 'mvnw.cmd')
    $jar = Join-Path $backendDir 'target\feedbackiq-backend-1.0.0.jar'

    if (Test-Path -LiteralPath $jar) {
        $java = Resolve-Executable @('java.exe', 'java')
        if (-not $java) { throw "Java 17+ is required to run the backend jar." }

        $newerSource = Get-ChildItem -LiteralPath (Join-Path $backendDir 'src') -Recurse -File -ErrorAction SilentlyContinue |
            Where-Object { $_.LastWriteTime -gt (Get-Item -LiteralPath $jar).LastWriteTime } |
            Select-Object -First 1
        if ($newerSource) {
            Write-Warning "Backend sources changed after the jar was built. Rebuild with: cd backend; mvn -DskipTests package"
        }

        $backendProcess = Start-LocalProcess -Name 'backend' -FilePath $java `
            -Arguments @('-jar', $jar) `
            -WorkingDirectory $backendDir
    }
    elseif ($maven) {
        $cmd = Resolve-Executable @('cmd.exe')
        $backendProcess = Start-LocalProcess -Name 'backend' -FilePath $cmd `
            -Arguments @('/c', "`"$maven`" -q -DskipTests spring-boot:run") `
            -WorkingDirectory $backendDir
    }
    else {
        throw "Neither $jar nor Maven was found. Build the backend with 'mvn -DskipTests package' first."
    }
}

if (-not $NoFrontend) {
    $frontendDir = Join-Path $root 'frontend'
    $npm = Resolve-Executable @('npm.cmd', 'npm')
    if (-not $npm) { throw "Node.js 18+ and npm are required for the frontend." }

    if (-not $SkipDeps -and -not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
        Write-Host "[setup] Installing frontend dependencies (first run)" -ForegroundColor Yellow
        Push-Location $frontendDir
        try {
            & $npm install
            if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
        }
        finally {
            Pop-Location
        }
    }

    $frontendProcess = Start-LocalProcess -Name 'frontend' -FilePath $npm `
        -Arguments @('run', 'dev') `
        -WorkingDirectory $frontendDir
}

Write-Host ""
Write-Host "Waiting for services..." -ForegroundColor White

if ($mlProcess) {
    Wait-Http -Name 'ml' -Url "http://localhost:$mlPort/health" -Timeout $TimeoutSeconds | Out-Null
}
if ($backendProcess) {
    Wait-Http -Name 'backend' -Url "http://localhost:$backendPort/actuator/health" -Timeout $TimeoutSeconds | Out-Null
}
if ($frontendProcess) {
    Wait-Http -Name 'frontend' -Url "http://localhost:$frontendPort/" -Timeout $TimeoutSeconds | Out-Null
}

Write-Host ""
Write-Host "FeedbackIQ" -ForegroundColor White
Write-Host "  Frontend : http://localhost:$frontendPort"
Write-Host "  Backend  : http://localhost:$backendPort  (Swagger: /swagger-ui.html)"
Write-Host "  ML       : http://localhost:$mlPort"
Write-Host ""
Write-Host "Sign in : admin@feedbackiq.local / Admin@12345" -ForegroundColor DarkGray
Write-Host "          demo@feedbackiq.local  / Demo@12345" -ForegroundColor DarkGray
Write-Host ""
Write-Host "Stop all : .\scripts\stop-local.ps1" -ForegroundColor Yellow
Write-Host "Logs     : $logDir" -ForegroundColor DarkGray
