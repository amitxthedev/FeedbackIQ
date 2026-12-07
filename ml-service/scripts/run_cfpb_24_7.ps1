# Runs CFPB 24/7 import+train loop (real local data). Safe to stop/restart.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$py = ".\.venv\Scripts\python.exe"
if (-not (Test-Path $py)) { $py = "python" }
& $py scripts/cfpb_24_7_train.py --source "C:\Users\amitr\Downloads\complaints.csv.zip" --chunk-size 5000 --batch-size 500 --max-train-records 50000 --sleep-seconds 10
