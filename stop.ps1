param(
    [switch]$Docker
)

$ErrorActionPreference = "SilentlyContinue"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

if ($Docker) {
    Write-Host "==> Dang dung Docker Compose..." -ForegroundColor Cyan
    docker compose down
    exit 0
}

$pidFile = Join-Path $Root ".vadiras_pids.json"
if (Test-Path $pidFile) {
    try {
        $data = Get-Content $pidFile -Raw | ConvertFrom-Json
        foreach ($procId in @($data.api_pid, $data.outbox_pid, $data.frontend_pid)) {
            if ($procId) {
                taskkill /PID $procId /T /F 2>$null | Out-Null
            }
        }
    } catch { }
    Remove-Item -Force $pidFile
}

$listeners = Get-NetTCPConnection -LocalPort 8000,5173 -State Listen -ErrorAction SilentlyContinue
foreach ($conn in $listeners) {
    taskkill /PID $conn.OwningProcess /T /F 2>$null | Out-Null
}

Start-Sleep -Milliseconds 300
$remaining = (Get-NetTCPConnection -LocalPort 8000,5173 -State Listen -ErrorAction SilentlyContinue | Measure-Object).Count
Write-Host "Da dung VADIRAS FLOW. Cong con mo (8000/5173): $remaining" -ForegroundColor Green
