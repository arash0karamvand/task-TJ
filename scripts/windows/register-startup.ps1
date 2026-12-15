<#
.SYNOPSIS
    ثبت اجرای خودکار پروژه هنگام روشن‌شدن سرور (Task Scheduler در Startup) و تنظیم شروع خودکار سرویس‌ها
#>
param(
    [string]$InstallDir = 'C:\takhtjamshid',
    [string]$SiteName = 'takhtjamshid',
    [string]$AppPoolName = 'takhtjamshid',
    [string]$TaskName = 'TakhtJamshid-Startup',
    [string]$MySqlService = '',
    [int]$MySqlPort = 3306
)

. (Join-Path $PSScriptRoot 'common.ps1')
Assert-Administrator
Import-Module WebAdministration

# Resolve MySQL service name
if (-not $MySqlService -or -not (Get-Service -Name $MySqlService -ErrorAction SilentlyContinue)) {
    $infoFile = Join-Path $InstallDir 'logs\mysql-service.txt'
    if (Test-Path $infoFile) {
        $candidate = (Get-Content $infoFile | Select-Object -First 1).Trim()
        if (Get-Service -Name $candidate -ErrorAction SilentlyContinue) { $MySqlService = $candidate }
    }
}
if (-not $MySqlService -or -not (Get-Service -Name $MySqlService -ErrorAction SilentlyContinue)) {
    $svcObj = Get-CimInstance Win32_Service | Where-Object { $_.PathName -match 'mysqld(\.exe)?' } | Select-Object -First 1
    if ($svcObj) { $MySqlService = $svcObj.Name }
}

# Automatic start + recovery for MySQL and IIS
$servicesToHarden = @('W3SVC')
if ($MySqlService) { $servicesToHarden += $MySqlService }
foreach ($name in $servicesToHarden) {
    try {
        & sc.exe config $name start= auto | Out-Null
        & sc.exe failure $name reset= 86400 actions= restart/5000/restart/10000/restart/30000 | Out-Null
        Write-Ok "Service $name set to auto-start with automatic recovery"
    } catch {
        Write-Warn2 "Could not update service $name : $($_.Exception.Message)"
    }
}

# IIS site / app pool auto-start
try {
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name serverAutoStart -Value $true -ErrorAction SilentlyContinue
    Set-ItemProperty "IIS:\AppPools\$AppPoolName" -Name autoStart -Value $true -ErrorAction SilentlyContinue
    Set-ItemProperty "IIS:\AppPools\$AppPoolName" -Name startMode -Value 'AlwaysRunning' -ErrorAction SilentlyContinue
} catch {}

# Persist service name for the startup script
$logsDir = Join-Path $InstallDir 'logs'
New-Item -ItemType Directory -Path $logsDir -Force | Out-Null
if ($MySqlService) { Set-Content -Path (Join-Path $logsDir 'mysql-service.txt') -Value $MySqlService -Encoding ASCII }

$startupScript = Join-Path $PSScriptRoot 'startup-check.ps1'
if (-not (Test-Path $startupScript)) { throw "startup-check.ps1 in $PSScriptRoot not found." }

# Install folder for scripts may be moved/copied under InstallDir\scripts\windows; prefer that stable path
$stableDir = Join-Path $InstallDir 'scripts\windows'
if (Test-Path $stableDir) {
    $stableScript = Join-Path $stableDir 'startup-check.ps1'
    $srcFull = [System.IO.Path]::GetFullPath($startupScript)
    $dstFull = [System.IO.Path]::GetFullPath($stableScript)
    if ($srcFull -ne $dstFull) { Copy-Item $startupScript $stableScript -Force }
    $startupScript = $stableScript
}

$scriptDir = Split-Path -Parent $startupScript
$cmdPath = Join-Path $scriptDir 'run-startup.cmd'
$cmdContent = "@echo off`r`npowershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$startupScript`" -InstallDir `"$InstallDir`" -SiteName `"$SiteName`" -AppPoolName `"$AppPoolName`" -MySqlService `"$MySqlService`" -MySqlPort $MySqlPort`r`n"
[System.IO.File]::WriteAllText($cmdPath, $cmdContent, [System.Text.Encoding]::ASCII)
& schtasks.exe /Create /TN $TaskName /TR "`"$cmdPath`"" /SC ONSTART /RU SYSTEM /RL HIGHEST /F | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'ثبت Scheduled Task برای Startup ناموفق بود.' }
Write-Ok "Startup task '$TaskName' registered for SYSTEM at boot"

# Also run it once now to make sure everything is up
try {
    & schtasks.exe /Run /TN $TaskName | Out-Null
    Write-Ok 'Startup task triggered once'
} catch {}

Write-Host ''
Write-Host "Startup task: $TaskName (runs at every boot as SYSTEM)" -ForegroundColor Green
Write-Host "Log file: $logsDir\startup.log"
