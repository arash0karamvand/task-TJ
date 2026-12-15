# توابع کمکی مشترک اسکریپت‌های استقرار IIS — سازگار با Windows Server 2012 R2 / 2016 / 2019 / 2022 و PowerShell 5.1

$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

function Assert-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'این اسکریپت باید با دسترسی Administrator اجرا شود (PowerShell را با Run as administrator باز کنید).'
    }
}

function Write-Step([string]$Message) { Write-Host "==> $Message" -ForegroundColor Cyan }
function Write-Ok([string]$Message) { Write-Host "  [OK] $Message" -ForegroundColor Green }
function Write-Warn2([string]$Message) { Write-Host "  [WARN] $Message" -ForegroundColor Yellow }

function New-RandomPassword {
    param([int]$Length = 24)
    $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%^*-_=+'
    $bytes = New-Object byte[] ($Length)
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    $result = ''
    for ($i = 0; $i -lt $Length; $i++) {
        $result += $chars[$bytes[$i] % $chars.Length]
    }
    return $result
}

function Download-File {
    param([string]$Url, [string]$OutFile)
    Write-Host "  Downloading $Url ..."
    $dir = Split-Path -Parent $OutFile
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    if (Test-Path $OutFile) { Remove-Item $OutFile -Force }
    try {
        Invoke-WebRequest -Uri $Url -OutFile $OutFile -UseBasicParsing -TimeoutSec 300
    } catch {
        throw "دانلود از $Url ناموفق بود: $($_.Exception.Message). فایل را دستی دانلود کنید و مسیر آن را با پارامتر مربوطه بدهید."
    }
    if (-not (Test-Path $OutFile) -or (Get-Item $OutFile).Length -lt 1024) {
        throw "فایل دانلودشده معتبر نیست: $OutFile"
    }
}

function Expand-ZipArchiveCompat {
    param([string]$ZipPath, [string]$Destination, [switch]$Force)
    if (-not (Test-Path $Destination)) { New-Item -ItemType Directory -Path $Destination -Force | Out-Null }
    if ($Force) { Get-ChildItem -Path $Destination -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue }
    try {
        Expand-Archive -Path $ZipPath -DestinationPath $Destination -Force -ErrorAction Stop
    } catch {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $Destination)
    }
}

function Set-EnvValue {
    param([string]$Path, [string]$Key, [string]$Value)
    if (-not (Test-Path $Path)) { New-Item -ItemType File -Path $Path -Force | Out-Null }
    $lines = @(Get-Content -Path $Path -Encoding UTF8)
    $escapedKey = [regex]::Escape($Key)
    $pattern = "^\s*#?\s*$escapedKey\s*="
    $replacement = "$Key=$Value"
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match $pattern) {
            if ($lines[$i] -notmatch '^\s*#') {
                $lines[$i] = $replacement
                $found = $true
            } elseif (-not $found) {
                # only uncomment the first occurrence if key not set yet
                $lines[$i] = $replacement
                $found = $true
            }
        }
    }
    if (-not $found) { $lines += $replacement }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllLines($Path, [string[]]$lines, $utf8NoBom)
}

function Get-EnvValue {
    param([string]$Path, [string]$Key)
    if (-not (Test-Path $Path)) { return '' }
    $pattern = "^\s*$([regex]::Escape($Key))\s*=\s*(.*)$"
    foreach ($line in (Get-Content -Path $Path -Encoding UTF8)) {
        if ($line -match $pattern) {
            $value = $Matches[1].Trim()
            if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            return $value
        }
    }
    return ''
}

function Add-AclGrant {
    param([string]$Path, [string]$Identity, [string]$Rights)
    if (-not (Test-Path $Path)) { return }
    & icacls.exe $Path /grant "${Identity}:(OI)(CI)$Rights" /T /C /Q | Out-Null
}

function Ensure-FirewallPort {
    param([int]$Port, [string]$RuleName)
    try {
        $existing = Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue
        if (-not $existing) {
            New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Any | Out-Null
            Write-Ok "Firewall rule added for TCP $Port"
        }
    } catch {
        Write-Warn2 "Could not configure firewall rule for port $Port : $($_.Exception.Message)"
    }
}

function Get-MySqlClientPath {
    param([string]$HintDir = 'C:\mysql')
    $candidates = @(
        (Join-Path $HintDir 'bin\mysql.exe'),
        (Join-Path $HintDir 'mysql.exe'),
        'C:\mysql\bin\mysql.exe',
        'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe',
        'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe',
        'C:\xampp\mysql\bin\mysql.exe',
        'C:\xampp\mysql\bin\mariadb.exe'
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
    try {
        $svc = Get-CimInstance Win32_Service | Where-Object { $_.PathName -match 'mysqld' } | Select-Object -First 1
        if ($svc -and $svc.PathName -match '^"([^"]+)"') {
            $exeDir = Split-Path -Parent $Matches[1]
            foreach ($c in @((Join-Path $exeDir 'mysql.exe'), (Join-Path (Split-Path -Parent $exeDir) 'bin\mysql.exe'))) {
                if (Test-Path $c) { return $c }
            }
        }
    } catch {}
    return $null
}

function Register-PhpFastCgi {
    param([string]$PhpDir = 'C:\PHP')
    $phpCgi = Join-Path $PhpDir 'php-cgi.exe'
    if (-not (Test-Path $phpCgi)) { throw "php-cgi.exe در $PhpDir پیدا نشد." }

    Import-Module WebAdministration

    # 1) FastCGI application entry
    $fastCgiValue = @{
        fullPath             = $phpCgi
        arguments            = ''
        maxInstances         = '8'
        instanceMaxRequests  = '10000'
        activityTimeout      = '120'
        requestTimeout       = '120'
        queueLength          = '1000'
        rapidFailsPerMinute  = '10'
    }
    $existingApp = $null
    try {
        $existingApp = Get-WebConfiguration -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter "system.webServer/fastCgi/application[@fullPath='$phpCgi']" -ErrorAction SilentlyContinue
    } catch {}
    if (-not $existingApp) {
        Add-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter 'system.webServer/fastCgi' -Name '.' -Value $fastCgiValue
        Write-Ok "FastCGI application registered for $phpCgi"
    }

    # 2) PHP handler mapping (global)
    $existingHandler = $null
    try {
        $existingHandler = Get-WebConfiguration -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter "system.webServer/handlers/add[@name='PHP_FastCGI']" -ErrorAction SilentlyContinue
    } catch {}
    if (-not $existingHandler) {
        $handlerValue = @{
            name            = 'PHP_FastCGI'
            path            = '*.php'
            verb            = 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS'
            modules         = 'FastCgiModule'
            scriptProcessor = $phpCgi
            resourceType    = 'Either'
            requireAccess   = 'Script'
        }
        Add-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter 'system.webServer/handlers' -Name '.' -Value $handlerValue
        Write-Ok 'PHP_FastCGI handler registered'
    }

    # 3) Make sure PATCH/DELETE/PUT/OPTIONS are allowed by IIS request filtering
    Set-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter 'system.webServer/security/requestFiltering/verbs' -Name 'allowUnlisted' -Value $true -ErrorAction SilentlyContinue

    # 4) Allow HTTP_AUTHORIZATION server variable for URL Rewrite (Sanctum bearer token)
    $allowedVar = $null
    try {
        $allowedVar = Get-WebConfiguration -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter "system.webServer/rewrite/allowedServerVariables/add[@name='HTTP_AUTHORIZATION']" -ErrorAction SilentlyContinue
    } catch {}
    if (-not $allowedVar) {
        Add-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter 'system.webServer/rewrite/allowedServerVariables' -Name '.' -Value @{ name = 'HTTP_AUTHORIZATION' }
        Write-Ok 'HTTP_AUTHORIZATION allowed in URL Rewrite'
    }

    # 5) Disable WebDAV (it blocks PUT/PATCH/DELETE on IIS)
    try {
        $webdavModule = Get-WebConfiguration -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter "system.webServer/modules/add[@name='WebDAVModule']" -ErrorAction SilentlyContinue
        if ($webdavModule) {
            & "$env:windir\system32\inetsrv\appcmd.exe" set config -section:system.webServer/modules /-[name='WebDAVModule'] /commit:apphost | Out-Null
            Write-Ok 'WebDAVModule removed'
        }
        $webdavHandler = Get-WebConfiguration -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter "system.webServer/handlers/add[@name='WebDAV']" -ErrorAction SilentlyContinue
        if ($webdavHandler) {
            & "$env:windir\system32\inetsrv\appcmd.exe" set config -section:system.webServer/handlers /-[name='WebDAV'] /commit:apphost | Out-Null
            Write-Ok 'WebDAV handler removed'
        }
    } catch {
        Write-Warn2 "WebDAV cleanup skipped: $($_.Exception.Message)"
    }
}
