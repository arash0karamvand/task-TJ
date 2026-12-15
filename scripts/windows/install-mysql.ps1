<#
.SYNOPSIS
    نصب/پیکربندی MySQL 8.4 به‌صورت سرویس ویندوز + ساخت دیتابیس و کاربر برنامه
.DESCRIPTION
    اگر سرویس MySQL از قبل روی سرور نصب باشد از همان استفاده می‌کند؛ در غیر این صورت
    نسخه ZIP رسمی MySQL 8.4 را دانلود، راه‌اندازی و به‌صورت سرویس Automatic با Recovery ثبت می‌کند.
#>
param(
    [string]$MySqlDir = 'C:\mysql',
    [string]$MySqlVersion = '8.4.3',
    [string]$MySqlZipPath = '',
    [string]$ServiceName = 'MySQL84',
    [int]$Port = 3306,
    [string]$Database = 'takhtjamshid',
    [string]$DbUser = 'takhtjamshid',
    [string]$DbPassword = '',
    [string]$RootPassword = '',
    [string]$InfoFile = ''
)

. (Join-Path $PSScriptRoot 'common.ps1')
Assert-Administrator

if (-not $DbPassword) { $DbPassword = New-RandomPassword 24 }
if (-not $RootPassword) { $RootPassword = New-RandomPassword 24 }

$mysqlExe = $null
$existingService = $null

# Detect an existing MySQL/MariaDB service
try {
    $existingService = Get-CimInstance Win32_Service | Where-Object { $_.PathName -match 'mysqld(\.exe)?' } | Select-Object -First 1
} catch {}
if (-not $existingService) {
    $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if ($svc) { $existingService = Get-CimInstance Win32_Service -Filter "Name='$ServiceName'" }
}

$sqlEscape = { param($v) $v.Replace('\', '\\').Replace("'", "''") }

function Invoke-MySql {
    param([string]$Exe, [string]$Password, [string]$Sql, [switch]$UseRoot, [string]$User = '')
    $mysqlArgs = @('--protocol=tcp', '-h', '127.0.0.1', '-P', "$Port", '--default-character-set=utf8mb4')
    if ($UseRoot) {
        $mysqlArgs += @('-u', 'root')
        if ($Password) { $mysqlArgs += "--password=$Password" }
    } else {
        $mysqlArgs += @('-u', $User, "--password=$Password")
    }
    $mysqlArgs += @('-e', $Sql)
    $output = & $Exe @mysqlArgs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "MySQL command failed: $output" }
    return $output
}

if ($existingService) {
    Write-Step "Existing MySQL service detected: $($existingService.Name)"
    $ServiceName = $existingService.Name
    $pathName = $existingService.PathName
    $mysqldPath = ''
    if ($pathName -match '^"([^"]+)"') { $mysqldPath = $Matches[1] }
    elseif ($pathName -match '^(\S+)') { $mysqldPath = $Matches[1] }
    if ($mysqldPath) {
        $exeDir = Split-Path -Parent $mysqldPath
        foreach ($c in @((Join-Path $exeDir 'mysql.exe'), (Join-Path (Split-Path -Parent $exeDir) 'bin\mysql.exe'))) {
            if (Test-Path $c) { $mysqlExe = $c; break }
        }
    }
    if (-not $mysqlExe) { $mysqlExe = Get-MySqlClientPath -HintDir $MySqlDir }
    if (-not $mysqlExe) { throw 'سرویس MySQL پیدا شد اما mysql.exe پیدا نشد؛ مسیر نصب MySQL را بررسی کنید.' }

    # Make sure service starts automatically with automatic recovery
    & sc.exe config $ServiceName start= auto | Out-Null
    & sc.exe failure $ServiceName reset= 86400 actions= restart/5000/restart/10000/restart/30000 | Out-Null
    if ((Get-Service -Name $ServiceName).Status -ne 'Running') { Start-Service -Name $ServiceName }
    Write-Ok "Using existing service $ServiceName ($mysqlExe)"
} else {
    Write-Step "Installing MySQL $MySqlVersion into $MySqlDir"
    $zip = $MySqlZipPath
    if (-not $zip -or -not (Test-Path $zip)) {
        $zipName = "mysql-$MySqlVersion-winx64.zip"
        $url = "https://dev.mysql.com/get/Downloads/MySQL-" + $MySqlVersion.Split('.')[0] + '.' + $MySqlVersion.Split('.')[1] + "/$zipName"
        $zip = Join-Path $env:TEMP $zipName
        Download-File -Url $url -OutFile $zip
    }
    if (Test-Path $MySqlDir) { Remove-Item $MySqlDir -Recurse -Force -ErrorAction SilentlyContinue }
    Expand-ZipArchiveCompat -ZipPath $zip -Destination $MySqlDir
    # ZIP has a top-level folder like mysql-8.4.3-winx64; flatten it into $MySqlDir
    if (-not (Test-Path (Join-Path $MySqlDir 'bin\mysqld.exe'))) {
        $inner = Get-ChildItem -Path $MySqlDir -Directory | Select-Object -First 1
        if ($inner) {
            $tmp = "$MySqlDir-tmp"
            if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
            $innerName = $inner.Name
            Move-Item $MySqlDir $tmp
            Move-Item (Join-Path $tmp $innerName) $MySqlDir -Force
            Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    $mysqldExe = Join-Path $MySqlDir 'bin\mysqld.exe'
    $mysqlExe = Join-Path $MySqlDir 'bin\mysql.exe'
    if (-not (Test-Path $mysqldExe)) { throw "mysqld.exe در $MySqlDir پیدا نشد." }

    $dataDir = Join-Path $MySqlDir 'data'
    New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
    $myIni = Join-Path $MySqlDir 'my.ini'
    $baseFwd = ($MySqlDir -replace '\\', '/')
    $dataFwd = ($dataDir -replace '\\', '/')
    $iniContent = @"
[mysqld]
basedir=$baseFwd
datadir=$dataFwd
port=$Port
bind-address=127.0.0.1
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
max_connections=100
default_storage_engine=InnoDB
sql_mode=STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION
[client]
default-character-set=utf8mb4
port=$Port
"@
    [System.IO.File]::WriteAllText($myIni, $iniContent, (New-Object System.Text.UTF8Encoding($false)))

    Write-Step 'Initializing MySQL data directory'
    & $mysqldExe --defaults-file="$myIni" --initialize-insecure --console
    if ($LASTEXITCODE -ne 0) { throw 'MySQL initialization failed.' }

    Write-Step "Registering MySQL service $ServiceName"
    & $mysqldExe --install $ServiceName --defaults-file="$myIni"
    if ($LASTEXITCODE -ne 0) { throw "Could not install MySQL service $ServiceName" }
    & sc.exe config $ServiceName start= auto | Out-Null
    & sc.exe failure $ServiceName reset= 86400 actions= restart/5000/restart/10000/restart/30000 | Out-Null
    Start-Service -Name $ServiceName

    # Wait until port is ready
    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        try {
            $tcp = New-Object System.Net.Sockets.TcpClient
            $tcp.Connect('127.0.0.1', $Port)
            $tcp.Close()
            $ready = $true
            break
        } catch { Start-Sleep -Seconds 1 }
    }
    if (-not $ready) { throw 'MySQL service did not start listening in time. Check Event Viewer / MySQL error log.' }
    Write-Ok 'MySQL service installed and started'

    # Set root password (fresh install has empty root password)
    $rootEsc = & $sqlEscape $RootPassword
    Invoke-MySql -Exe $mysqlExe -Password '' -UseRoot -Sql "ALTER USER 'root'@'localhost' IDENTIFIED BY '$rootEsc'; FLUSH PRIVILEGES;" | Out-Null
    $dbEsc = & $sqlEscape $Database
    $userEsc = & $sqlEscape $DbUser
    $passEsc = & $sqlEscape $DbPassword
    $sql = @"
CREATE DATABASE IF NOT EXISTS ``$dbEsc`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$userEsc'@'localhost' IDENTIFIED BY '$passEsc';
CREATE USER IF NOT EXISTS '$userEsc'@'127.0.0.1' IDENTIFIED BY '$passEsc';
ALTER USER '$userEsc'@'localhost' IDENTIFIED BY '$passEsc';
ALTER USER '$userEsc'@'127.0.0.1' IDENTIFIED BY '$passEsc';
GRANT ALL PRIVILEGES ON ``$dbEsc``.* TO '$userEsc'@'localhost';
GRANT ALL PRIVILEGES ON ``$dbEsc``.* TO '$userEsc'@'127.0.0.1';
FLUSH PRIVILEGES;
"@
    Invoke-MySql -Exe $mysqlExe -Password $RootPassword -UseRoot -Sql $sql | Out-Null
    Write-Ok "Database '$Database' and user '$DbUser' created"
}

# For an existing service: make sure database + user exist
if ($existingService) {
    $dbEsc = & $sqlEscape $Database
    $userEsc = & $sqlEscape $DbUser
    $passEsc = & $sqlEscape $DbPassword
    $rootPassToTry = $RootPassword
    $rootWorks = $false
    foreach ($tryPass in @($rootPassToTry, '')) {
        try {
            Invoke-MySql -Exe $mysqlExe -Password $tryPass -UseRoot -Sql 'SELECT 1;' | Out-Null
            $rootPassToTry = $tryPass
            $rootWorks = $true
            break
        } catch {}
    }
    if (-not $rootWorks) {
        throw 'اتصال root به MySQL موجود برقرار نشد. رمز root فعلی را با پارامتر -RootPassword بدهید یا کاربر/دیتابیس را دستی بسازید.'
    }
    $sql = @"
CREATE DATABASE IF NOT EXISTS ``$dbEsc`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$userEsc'@'localhost' IDENTIFIED BY '$passEsc';
CREATE USER IF NOT EXISTS '$userEsc'@'127.0.0.1' IDENTIFIED BY '$passEsc';
ALTER USER '$userEsc'@'localhost' IDENTIFIED BY '$passEsc';
ALTER USER '$userEsc'@'127.0.0.1' IDENTIFIED BY '$passEsc';
GRANT ALL PRIVILEGES ON ``$dbEsc``.* TO '$userEsc'@'localhost';
GRANT ALL PRIVILEGES ON ``$dbEsc``.* TO '$userEsc'@'127.0.0.1';
FLUSH PRIVILEGES;
"@
    Invoke-MySql -Exe $mysqlExe -Password $rootPassToTry -UseRoot -Sql $sql | Out-Null
    Write-Ok "Database '$Database' and user '$DbUser' are ready on existing service $ServiceName"
}

# Persist resolved service name for startup script / deploy
if ($InfoFile) {
    $infoDir = Split-Path -Parent $InfoFile
    if ($infoDir -and -not (Test-Path $infoDir)) { New-Item -ItemType Directory -Path $infoDir -Force | Out-Null }
    Set-Content -Path $InfoFile -Value $ServiceName -Encoding ASCII
}

Write-Ok "MySQL ready on 127.0.0.1:$Port (service: $ServiceName)"
