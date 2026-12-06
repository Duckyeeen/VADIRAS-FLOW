param(
    [switch]$Docker,
    [switch]$SkipCheck,
    [switch]$ResetDb
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

if ($Docker) {
    Write-Host "==> Dang khoi chay Full-Stack 8 dich vu bang Docker Compose..." -ForegroundColor Cyan
    docker compose up --build -d
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Docker Compose khoi chay that bai (hay dam bao Docker Desktop dang mo)."
        exit 1
    }
    Write-Host "==> Dang chay migration va nap du lieu mau..." -ForegroundColor Cyan
    docker compose exec api python -m alembic upgrade head
    docker compose exec api python -m scripts.seed_demo
    docker compose exec api python -m scripts.seed_demo_companies
    if (-not $SkipCheck) {
        python "$Root\scripts\check_stack.py"
        if ($LASTEXITCODE -ne 0) { exit 1 }
    }
    Write-Host "`nSan sang! Giao dien: http://localhost:5173 | API Docs: http://localhost:8000/docs | Temporal UI: http://localhost:8080 | Mailpit: http://localhost:8025" -ForegroundColor Green
    exit 0
}

Write-Host "==> VADIRAS FLOW: Khoi dong toan bo he thong (1 lenh)..." -ForegroundColor Cyan

# 1. Kiem tra cong cu toi thieu
$pythonCmd = Get-Command python -ErrorAction SilentlyContinue
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $pythonCmd) { Write-Error "Khong tim thay Python tren PATH."; exit 1 }
if (-not $nodeCmd) { Write-Error "Khong tim thay Node.js tren PATH."; exit 1 }

# 2. Cai dat frontend dependencies neu chua co
$feDir = Join-Path $Root "frontend"
$viteEntry = Join-Path $feDir "node_modules\vite\bin\vite.js"
if (-not (Test-Path $viteEntry)) {
    Write-Host "==> Dang cai dat thu vien Frontend (npm ci)..." -ForegroundColor Yellow
    npm --prefix "$feDir" ci
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

# 3. Giai phong cong 8000 va 5173 neu con tien trinh cu
$oldListeners = Get-NetTCPConnection -LocalPort 8000,5173 -State Listen -ErrorAction SilentlyContinue
foreach ($conn in $oldListeners) {
    taskkill /PID $conn.OwningProcess /T /F 2>$null | Out-Null
}
Start-Sleep -Milliseconds 300

# 4. Cau hinh moi truong cuc bo (lien ket dong bo FE Proxy -> BE -> DB + Local Workflow Fallback)
$env:APP_ENV = "development"
$env:DEMO_MODE = "true"
$env:DEMO_AUTO_VERIFY_EMAIL = "true"
$env:TEMPORAL_LOCAL_FALLBACK_ENABLED = "true"
if (-not $env:DATABASE_URL) {
    $env:DATABASE_URL = "sqlite+aiosqlite:///./vadiraflow_dev.db"
}
if (-not $env:CORS_ALLOWED_ORIGINS) {
    $env:CORS_ALLOWED_ORIGINS = "http://localhost:3000,http://localhost:5173"
}

if ($ResetDb) {
    Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $Root "vadiraflow_dev.db")
}

# 5. Migration & Nap du lieu mau idempotent
Write-Host "==> Dang nang cap CSDL (alembic) & nap du lieu mau..." -ForegroundColor Cyan
python -m alembic upgrade head
if ($LASTEXITCODE -ne 0) { exit 1 }
python -m scripts.seed_demo
if ($LASTEXITCODE -ne 0) { exit 1 }
python -m scripts.seed_demo_companies
if ($LASTEXITCODE -ne 0) { exit 1 }

# 6. Khoi chay 3 tien trinh nen: Backend API, Outbox Worker, Frontend Vite
$logDir = Join-Path $Root ".vadiras_logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$apiProc = Start-Process -FilePath $pythonCmd.Source `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $Root `
    -RedirectStandardOutput (Join-Path $logDir "api.out.log") `
    -RedirectStandardError (Join-Path $logDir "api.err.log") `
    -WindowStyle Hidden -PassThru

$outboxProc = Start-Process -FilePath $pythonCmd.Source `
    -ArgumentList "-m", "app.modules.observability.outbox" `
    -WorkingDirectory $Root `
    -RedirectStandardOutput (Join-Path $logDir "outbox.out.log") `
    -RedirectStandardError (Join-Path $logDir "outbox.err.log") `
    -WindowStyle Hidden -PassThru

$env:VITE_API_BASE_URL = "/api/v1"
$env:VITE_USE_MOCK_DATA = "false"
$feProc = Start-Process -FilePath $nodeCmd.Source `
    -ArgumentList "node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5173" `
    -WorkingDirectory $feDir `
    -RedirectStandardOutput (Join-Path $logDir "frontend.out.log") `
    -RedirectStandardError (Join-Path $logDir "frontend.err.log") `
    -WindowStyle Hidden -PassThru

$pidRecord = @{
    api_pid = $apiProc.Id
    outbox_pid = $outboxProc.Id
    frontend_pid = $feProc.Id
    started_at = (Get-Date).ToString("o")
} | ConvertTo-Json
$pidRecord | Set-Content -Path (Join-Path $Root ".vadiras_pids.json") -Encoding UTF8

# 7. Cho API & Vite san sang
Write-Host "==> Dang cho Backend (:8000) va Frontend (:5173) khoi dong..." -ForegroundColor Cyan
$readyOk = $false
for ($i = 0; $i -lt 30; $i++) {
    $p8000 = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
    $p5173 = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
    if ($p8000 -and $p5173) {
        $readyOk = $true
        break
    }
    Start-Sleep -Seconds 1
}

if (-not $readyOk) {
    Write-Error "Qua thoi gian cho cong 8000/5173. Kiem tra log tai .vadiras_logs\*.err.log"
    exit 1
}

# 8. Tu dong kiem tra lien ket FE -> Proxy -> BE -> DB -> AI/Workflow
if (-not $SkipCheck) {
    Write-Host "==> Dang kiem tra lien ket toan trinh FE <-> BE <-> DB <-> AI/Workflow..." -ForegroundColor Cyan
    python "$Root\scripts\check_stack.py"
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Kiem tra lien ket that bai. Kiem tra log tai .vadiras_logs\"
        exit 1
    }
}

Write-Host ""
Write-Host "==================================================================" -ForegroundColor Green
Write-Host " VADIRAS FLOW DA SAN SANG (DA KET NOI FE <-> BE <-> DB)" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Green
Write-Host "  Giao dien Web      : http://localhost:5173"
Write-Host "  Backend API / Docs : http://localhost:8000/docs"
Write-Host "  Tai khoan Sao Viet : SVT-M-0001 / VadirasDemo#2026"
Write-Host "  Tai khoan Demo VDR : VDR-M-0001 / VadirasDemo#2026"
Write-Host "  Khach hang BML     : van.dinh@logistics.example.com / VadirasDemo#2026"
Write-Host "  Dung he thong      : .\stop.ps1"
Write-Host "==================================================================" -ForegroundColor Green
