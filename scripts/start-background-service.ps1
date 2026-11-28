param([int]$Port = 3000)

$ErrorActionPreference = "Continue"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $ProjectRoot

$LogDir = Join-Path $ProjectRoot ".deploy-logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$ServiceLog = Join-Path $LogDir "autostart-watchdog.log"

function Write-Log([string]$msg) {
  $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
  Add-Content -Path $ServiceLog -Value "[$ts] $msg" -Encoding UTF8
}

function Ensure-TailscaleFunnel([int]$TargetPort) {
  $tsBin = "C:\Program Files\Tailscale\tailscale.exe"
  if (-not (Test-Path $tsBin)) { return }

  # Luon bat lai iphlpsvc truoc (nhieu cong cu toi uu Windows tu tat service nay khi khoi dong)
  $iphlp = Get-Service -Name "iphlpsvc" -ErrorAction SilentlyContinue
  if ($iphlp -and $iphlp.Status -ne "Running") {
    Write-Log "Phat hien iphlpsvc dang tat -> dang bat lai Automatic & Start..."
    Set-Service -Name "iphlpsvc" -StartupType Automatic -ErrorAction SilentlyContinue
    Start-Service -Name "iphlpsvc" -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
  }

  $tsSvc = Get-Service -Name "Tailscale" -ErrorAction SilentlyContinue
  if ($tsSvc -and $tsSvc.Status -ne "Running") {
    Write-Log "Phat hien Tailscale dang tat -> dang khoi dong service Tailscale..."
    Set-Service -Name "Tailscale" -StartupType Automatic -ErrorAction SilentlyContinue
    Start-Service -Name "Tailscale" -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 4
  }

  $funnelStatus = & $tsBin funnel status 2>&1 | Out-String
  if ($funnelStatus -notmatch "127\.0\.0\.1:$TargetPort") {
    & $tsBin funnel --bg $TargetPort 2>&1 | Out-Null
    Write-Log "Da kich hoat lai Tailscale Funnel tren cong $TargetPort."
  }
}

Write-Log "=== Khoi dong dich vu nen E-Learning LHU (Port $Port) ==="

# 1. Dam bao SQL Server 2019 dang chay
$sqlSvc = Get-Service -Name "MSSQLSERVER" -ErrorAction SilentlyContinue
if ($sqlSvc -and $sqlSvc.Status -ne "Running") {
  Write-Log "Dang bat service MSSQLSERVER..."
  Start-Service -Name "MSSQLSERVER" -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
}

# 2. Dam bao iphlpsvc + Tailscale + Funnel dang chay
Ensure-TailscaleFunnel -TargetPort $Port

# 3. Xac dinh duong dan node.exe & next binary tuyet doi (an toan khi chay duoi quyen SYSTEM)
$NodeExe = @(
  "C:\Program Files\nodejs\node.exe",
  (Get-Command node -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

$NextBin = Join-Path $ProjectRoot "node_modules\next\dist\bin\next"

if (-not $NodeExe -or -not (Test-Path $NextBin)) {
  Write-Log "LOI: Khong tim thay node.exe ($NodeExe) hoac next ($NextBin)."
  exit 1
}

# 4. Vong lap giam sat: chay Next.js Production + kiem tra dinh ky Tailscale moi 30s
$OutLog = Join-Path $LogDir "next-service.out.log"
$ErrLog = Join-Path $LogDir "next-service.err.log"

while ($true) {
  $existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $existing) {
    if ($c.OwningProcess -ne $PID) {
      Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    }
  }

  Write-Log "Dang khoi chay Next.js Production (127.0.0.1:$Port)..."
  $env:NODE_ENV = "production"
  $proc = Start-Process -FilePath $NodeExe `
    -ArgumentList "`"$NextBin`"", "start", "-H", "127.0.0.1", "-p", "$Port" `
    -WorkingDirectory $ProjectRoot `
    -RedirectStandardOutput $OutLog `
    -RedirectStandardError $ErrLog `
    -WindowStyle Hidden `
    -PassThru

  # Trong luc Next.js dang chay, kiem tra moi 30s de tu dong bat lai iphlpsvc/Tailscale neu bi Windows tat sau logon
  while (-not $proc.HasExited) {
    Start-Sleep -Seconds 30
    Ensure-TailscaleFunnel -TargetPort $Port
  }

  Write-Log "Canh bao: Next.js thoat voi ma $($proc.ExitCode). Tu dong khoi dong lai sau 5 giay..."
  Start-Sleep -Seconds 5
}
