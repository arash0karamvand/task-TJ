<#
.SYNOPSIS
    اسکریپت اجرای خودکار در بوت ویندوز: اطمینان از روشن‌بودن MySQL، IIS، App Pool و سایت
    توسط Task Scheduler در زمان Startup و با کاربر SYSTEM اجرا می‌شود.
#>
param(
    [string]$InstallDir = 'C:\takhtjamshid',
    [string]$SiteName = 'takhtjamshid',
    [string]$AppPoolName = 'takhtjamshid',
    [string]$MySqlService = '',
    [int]$MySqlPort = 3306,
    [string]$Url = ''
)

$logDir = Join-Path $InstallDir 'logs'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$logFile = Join-Path $logDir 'startup.log'

function Write-Log([string]$Message) {
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
    try { Add-Content -Path $logFile -Value $line -Encoding UTF8 } catch {}
}

function Ensure-ServiceRunning {
    param([string]$Name)
    $svc = Get-Service -Name $Name -ErrorAction SilentlyContinue
    if (-not $svc) { return $false }
    if ($svc.StartType -eq 'Disabled') {
        try { & sc.exe config $Name start= auto | Out-Null; Write-Log "Service $Name start type set to auto" } catch {}
    }
    if ($svc.Status -ne 'Running') {
        try {
            Start-Service -Name $Name -ErrorAction Stop
            Write-Log "Started service $Name"
        } catch {
            Write-Log "WARN: could not start service $Name : $($_.Exception.Message)"
        }
    }
    return $true
}

Write-Log '==== Startup check started ===='

# 1) Locate MySQL service (if not passed explicitly, find the one running mysqld)
if (-not $MySqlService -or -not (Get-Service -Name $MySqlService -ErrorAction SilentlyContinue)) {
    $serviceFile = Join-Path $logDir 'mysql-service.txt'
    if (Test-Path $serviceFile) {
        $candidate = (Get-Content $serviceFile -ErrorAction SilentlyContinue | Select-Object -First 1)
        if ($candidate -and (Get-Service -Name $candidate -ErrorAction SilentlyContinue)) { $MySqlService = $candidate.Trim() }
    }
}
if (-not $MySqlService -or -not (Get-Service -Name $MySqlService -ErrorAction SilentlyContinue)) {
    try {
        $svcObj = Get-CimInstance Win32_Service | Where-Object { $_.PathName -match 'mysqld(\.exe)?' } | Select-Object -First 1
        if ($svcObj) { $MySqlService = $svcObj.Name }
    } catch {}
}

if ($MySqlService) {
    Ensure-ServiceRunning -Name $MySqlService | Out-Null

    # Wait until MySQL is accepting TCP connections (max 90 seconds)
    $ready = $false
    for ($i = 0; $i -lt 45; $i++) {
        try {
            $tcp = New-Object System.Net.Sockets.TcpClient
            $tcp.Connect('127.0.0.1', $MySqlPort)
            $tcp.Close()
            $ready = $true
            break
        } catch { Start-Sleep -Seconds 2 }
    }
    if ($ready) { Write-Log "MySQL ($MySqlService) is listening on port $MySqlPort" }
    else { Write-Log "WARN: MySQL ($MySqlService) not listening on port $MySqlPort after 90s" }
} else {
    Write-Log 'WARN: MySQL service not found during startup check'
}

# 2) IIS and website
Ensure-ServiceRunning -Name 'W3SVC' | Out-Null
Start-Sleep -Seconds 3

try {
    Import-Module WebAdministration -ErrorAction Stop

    try {
        if ((Get-WebAppPoolState -Name $AppPoolName -ErrorAction SilentlyContinue).Value -ne 'Started') {
            Start-WebAppPool -Name $AppPoolName -ErrorAction SilentlyContinue
            Write-Log "Started app pool $AppPoolName"
        }
    } catch { Write-Log "WARN: app pool start failed: $($_.Exception.Message)" }

    $site = Get-Website -Name $SiteName -ErrorAction SilentlyContinue
    if ($site) {
        if ($site.State -ne 'Started') {
            Start-Website -Name $SiteName -ErrorAction SilentlyContinue
            Write-Log "Started website $SiteName"
        }
    } else {
        Write-Log "WARN: website $SiteName not found"
    }
} catch {
    Write-Log "WARN: IIS management failed: $($_.Exception.Message)"
}

# 3) Warm-up request (best effort)
if (-not $Url) {
    $envPath = Join-Path $InstallDir 'backend\.env'
    if (Test-Path $envPath) {
        $match = Select-String -Path $envPath -Pattern '^\s*APP_URL\s*=\s*(.+)$' | Select-Object -First 1
        if ($match) { $Url = $match.Matches[0].Groups[1].Value.Trim().Trim('"') }
    }
    if (-not $Url) { $Url = 'http://127.0.0.1/' }
}
Start-Sleep -Seconds 2
try {
    $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 30 -MaximumRedirection 5
    Write-Log "Warm-up $Url -> HTTP $($resp.StatusCode)"
} catch {
    Write-Log "WARN: warm-up request failed for ${Url}: $($_.Exception.Message)"
}

Write-Log '==== Startup check finished ===='
