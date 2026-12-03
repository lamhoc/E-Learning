param([int]$Port = 3000)

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host "Dang yeu cau quyen Administrator de bat service iphlpsvc va Tailscale..." -ForegroundColor Yellow
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Port $Port"
  exit 0
}

Write-Host "=== KHOI DONG LAI DICH VU PUBLIC E-LEARNING LHU ===" -ForegroundColor Cyan

# 1. Bat SQL Server neu dang tat
$sqlSvc = Get-Service -Name "MSSQLSERVER" -ErrorAction SilentlyContinue
if ($sqlSvc -and $sqlSvc.Status -ne "Running") {
  Start-Service -Name "MSSQLSERVER"
}
Write-Host "[1/4] SQL Server 2019: $((Get-Service MSSQLSERVER -ErrorAction SilentlyContinue).Status)" -ForegroundColor Green

# 2. Bat lai iphlpsvc + Tailscale
Set-Service -Name "iphlpsvc" -StartupType Automatic
Start-Service -Name "iphlpsvc"
Start-Sleep -Seconds 2
Set-Service -Name "Tailscale" -StartupType Automatic
Start-Service -Name "Tailscale"
Start-Sleep -Seconds 4
Write-Host "[2/4] iphlpsvc: $((Get-Service iphlpsvc).Status) | Tailscale: $((Get-Service Tailscale).Status)" -ForegroundColor Green

# 3. Kich hoat lai Tailscale Funnel va khoi dong lai Scheduled Task (nap watchdog moi)
$tsBin = "C:\Program Files\Tailscale\tailscale.exe"
& $tsBin funnel --bg $Port | Out-Null
Write-Host "[3/4] Tailscale Funnel:" -ForegroundColor Green
& $tsBin funnel status

$task = Get-ScheduledTask -TaskName "AutoBankELearningServer" -ErrorAction SilentlyContinue
if ($task) {
  Stop-ScheduledTask -TaskName "AutoBankELearningServer" -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 1
  Start-ScheduledTask -TaskName "AutoBankELearningServer"
}

# 4. Cho Next.js mo cong 3000 va kiem tra ket noi HTTPS thuc te (retry toi da 20s, tranh bao 502 gia luc dang khoi dong)
$publicHost = "e-learning.tail3de3b4.ts.net"
try {
  $tsJson = & $tsBin status --json 2>$null | ConvertFrom-Json
  if ($tsJson -and $tsJson.Self -and $tsJson.Self.DNSName) {
    $publicHost = $tsJson.Self.DNSName.TrimEnd(".")
  }
} catch {}

$ok = $false
$lastErr = ""
for ($i = 1; $i -le 10; $i++) {
  Start-Sleep -Seconds 2
  try {
    $res = Invoke-WebRequest -Uri "https://$publicHost/login" -UseBasicParsing -TimeoutSec 10
    if ($res.StatusCode -eq 200) {
      Write-Host "[4/4] PUBLIC HTTPS OK ($($res.StatusCode)): https://$publicHost" -ForegroundColor Green
      $ok = $true
      break
    }
  } catch {
    $lastErr = $_.Exception.Message
  }
}

if (-not $ok) {
  Write-Host "[4/4] Canh bao kiem tra HTTPS (https://$publicHost): $lastErr" -ForegroundColor Yellow
}
