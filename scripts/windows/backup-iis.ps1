<#
.SYNOPSIS
    پشتیبان‌گیری از پایگاه‌داده MySQL و فایل‌های پیوست (storage) + ثبت زمان‌بندی اختیاری
.EXAMPLE
    .\backup-iis.ps1 -InstallDir C:\takhtjamshid -KeepDays 14 -RegisterSchedule -Time '02:00'
#>
param(
    [string]$InstallDir = 'C:\takhtjamshid',
    [string]$BackupDir = 'C:\Backups\takhtjamshid',
    [int]$KeepDays = 14,
    [string]$MySqlDumpExe = '',
    [switch]$RegisterSchedule,
    [string]$Time = '02:00'
)

. (Join-Path $PSScriptRoot 'common.ps1')

$envPath = Join-Path $InstallDir 'backend\.env'
if (-not (Test-Path $envPath)) { throw ".env not found at $envPath" }

$dbHost = Get-EnvValue -Path $envPath -Key 'DB_HOST'; if (-not $dbHost) { $dbHost = '127.0.0.1' }
$dbPort = Get-EnvValue -Path $envPath -Key 'DB_PORT'; if (-not $dbPort) { $dbPort = '3306' }
$dbName = Get-EnvValue -Path $envPath -Key 'DB_DATABASE'; if (-not $dbName) { $dbName = 'takhtjamshid' }
$dbUser = Get-EnvValue -Path $envPath -Key 'DB_USERNAME'; if (-not $dbUser) { $dbUser = 'takhtjamshid' }
$dbPass = Get-EnvValue -Path $envPath -Key 'DB_PASSWORD'

if (-not $MySqlDumpExe) {
    $candidates = @(
        'C:\mysql\bin\mysqldump.exe',
        'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqldump.exe',
        'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe',
        'C:\xampp\mysql\bin\mysqldump.exe'
    )
    try {
        $svc = Get-CimInstance Win32_Service | Where-Object { $_.PathName -match 'mysqld' } | Select-Object -First 1
        if ($svc -and $svc.PathName -match '^"([^"]+)"') {
            $exeDir = Split-Path -Parent $Matches[1]
            $candidates = @((Join-Path $exeDir 'mysqldump.exe'), (Join-Path (Split-Path -Parent $exeDir) 'bin\mysqldump.exe')) + $candidates
        }
    } catch {}
    foreach ($c in $candidates) { if (Test-Path $c) { $MySqlDumpExe = $c; break } }
}
if (-not $MySqlDumpExe -or -not (Test-Path $MySqlDumpExe)) { throw 'mysqldump.exe پیدا نشد. مسیر آن را با -MySqlDumpExe بدهید.' }

New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$sqlFile = Join-Path $BackupDir "db-$stamp.sql"
$sqlZip = Join-Path $BackupDir "db-$stamp.zip"
$filesZip = Join-Path $BackupDir "storage-$stamp.zip"

Write-Step "Dumping database $dbName"
$env:MYSQL_PWD = $dbPass
try {
    & $MySqlDumpExe --protocol=tcp -h $dbHost -P $dbPort -u $dbUser --single-transaction --default-character-set=utf8mb4 --routines --triggers $dbName > $sqlFile
    if ($LASTEXITCODE -ne 0) { throw 'mysqldump failed.' }
} finally {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}
Compress-Archive -Path $sqlFile -DestinationPath $sqlZip -Force
Remove-Item $sqlFile -Force
Write-Ok "Database backup: $sqlZip"

$storagePath = Join-Path $InstallDir 'backend\storage\app'
if (Test-Path $storagePath) {
    Write-Step 'Archiving uploaded files (storage/app)'
    Compress-Archive -Path (Join-Path $storagePath '*') -DestinationPath $filesZip -Force -ErrorAction SilentlyContinue
    Write-Ok "Storage backup: $filesZip"
}

# Delete old backups
Get-ChildItem -Path $BackupDir -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } | Remove-Item -Force -ErrorAction SilentlyContinue
Write-Ok "Old backups older than $KeepDays days removed"

if ($RegisterSchedule) {
    $taskName = 'TakhtJamshid-DailyBackup'
    $cmd = "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$PSCommandPath`" -InstallDir `"$InstallDir`" -BackupDir `"$BackupDir`" -KeepDays $KeepDays"
    & schtasks.exe /Create /TN $taskName /TR $cmd /SC DAILY /ST $Time /RU SYSTEM /RL HIGHEST /F | Out-Null
    if ($LASTEXITCODE -eq 0) { Write-Ok "Daily backup task '$taskName' registered at $Time" }
    else { Write-Warn2 'Could not register scheduled backup task.' }
}
