param([int]$Port = 3000)

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host "Dang yeu cau quyen Administrator de cap nhat & khoi dong lai server..." -ForegroundColor Yellow
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Port $Port"
  exit 0
}

Set-Location $ProjectRoot
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  E-LEARNING LHU - CAP NHAT CODE TU GITHUB & REDEPLOY" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# 1. Kiem tra working tree an toan (khong ghi de file dang sua do)
$dirty = & git status --porcelain
if ($dirty) {
  Write-Host "[CANH BAO] Co file chua commit tren may:" -ForegroundColor Yellow
  $dirty | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
  Write-Host "Hay commit hoac stash truoc khi pull, tranh xung dot code." -ForegroundColor Red
  exit 1
}

$prevHead = (& git rev-parse HEAD).Trim()

# 2. Keo code moi nhat tu origin/main (chi fast-forward, an toan)
Write-Host "[1/5] Dang keo code moi tu GitHub (origin/main)..." -ForegroundColor Yellow
& git fetch origin main
if ($LASTEXITCODE -ne 0) {
  Write-Host "LOI: Khong the ket noi GitHub (git fetch that bai)." -ForegroundColor Red
  exit 1
}

$remoteHead = (& git rev-parse origin/main).Trim()
if ($prevHead -eq $remoteHead) {
  Write-Host "[1/5] Code tren may da la ban moi nhat ($($prevHead.Substring(0,7))). Van tiep tuc build & khoi dong lai..." -ForegroundColor Green
} else {
  & git pull --ff-only origin main
  if ($LASTEXITCODE -ne 0) {
    Write-Host "LOI: git pull --ff-only that bai (nhanh local bi lech voi origin/main). Can xu ly thu cong." -ForegroundColor Red
    exit 1
  }
  Write-Host "[1/5] Da cap nhat commit moi:" -ForegroundColor Green
  & git log --oneline "$prevHead..HEAD"
}

$changedFiles = if ($prevHead -ne $remoteHead) { & git diff --name-only $prevHead HEAD } else { @() }

# 3. Tu dong chay npm install neu package.json hoac package-lock.json thay doi
if ($changedFiles -match '^package(-lock)?\.json$') {
  Write-Host "[2/5] Phat hien thay doi thu vien -> dang chay npm install..." -ForegroundColor Yellow
  & npm.cmd install
  if ($LASTEXITCODE -ne 0) {
    Write-Host "LOI: npm install that bai! Giu nguyen server hien tai." -ForegroundColor Red
    exit 1
  }
} else {
  Write-Host "[2/5] Khong co thay doi package.json, bo qua npm install." -ForegroundColor Green
}

# 4. Tu dong chay db:init (idempotent) neu schema SQL thay doi
if ($changedFiles -match '^sql/') {
  Write-Host "[3/5] Phat hien cap nhat SQL -> dang chay npm run db:init..." -ForegroundColor Yellow
  & npm.cmd run db:init
  if ($LASTEXITCODE -ne 0) {
    Write-Host "LOI: db:init that bai! Giu nguyen server hien tai." -ForegroundColor Red
    exit 1
  }
} else {
  Write-Host "[3/5] Khong co thay doi schema SQL." -ForegroundColor Green
}

# 5. Build Production - neu loi thi dung ngay, tuyet doi khong tat server dang chay
Write-Host "[4/5] Dang bien dich ban Production (npm run build)..." -ForegroundColor Yellow
& npm.cmd run build
if ($LASTEXITCODE -ne 0) {
  Write-Host "LOI: npm run build that bai! Server cu van duoc giu nguyen de khong sap web." -ForegroundColor Red
  exit 1
}
Write-Host "[4/5] Build Production thanh cong 100%." -ForegroundColor Green

# 6. Khoi dong lai dich vu nen + kiem tra Tailscale Funnel + verify HTTPS
Write-Host "[5/5] Dang khoi dong lai server & kiem tra link HTTPS..." -ForegroundColor Yellow
& (Join-Path $PSScriptRoot "restart-public.ps1") -Port $Port
