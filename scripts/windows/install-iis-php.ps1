<#
.SYNOPSIS
    نصب و پیکربندی IIS + URL Rewrite + PHP 8.4 NTS برای اجرای Laravel روی ویندوز سرور
.EXAMPLE
    .\install-iis-php.ps1 -PhpDir C:\PHP
#>
param(
    [string]$PhpDir = 'C:\PHP',
    [string]$PhpVersion = '8.4',
    [string]$PhpZipPath = '',
    [string]$RewriteMsiPath = ''
)

. (Join-Path $PSScriptRoot 'common.ps1')
Assert-Administrator

# ------------------------------------------------------------------
# 1) IIS Windows features
# ------------------------------------------------------------------
Write-Step 'Enabling IIS and required Windows features'
$features = @(
    'Web-Server', 'Web-Common-Http', 'Web-Default-Doc', 'Web-Dir-Browsing',
    'Web-Http-Errors', 'Web-Static-Content', 'Web-Http-Redirect', 'Web-Health',
    'Web-Http-Logging', 'Web-Request-Monitor', 'Web-Performance', 'Web-Stat-Compression',
    'Web-Dyn-Compression', 'Web-Security', 'Web-Filtering', 'Web-ISAPI-Ext',
    'Web-ISAPI-Filter', 'Web-WebSockets', 'Web-Mgmt-Console', 'Web-Mgmt-Tools'
)
$available = Get-WindowsFeature | Where-Object { $features -contains $_.Name }
foreach ($f in $available) {
    if (-not $f.Installed) {
        Install-WindowsFeature -Name $f.Name -IncludeAllSubFeature -ErrorAction Stop | Out-Null
        Write-Ok "Feature installed: $($f.Name)"
    }
}
Write-Ok 'IIS features ready'

Import-Module WebAdministration

# Default Web Site usually occupies *:80; stop it so our site can bind port 80
$defaultSite = Get-Website -Name 'Default Web Site' -ErrorAction SilentlyContinue
if ($defaultSite) {
    if ($defaultSite.State -eq 'Started') { Stop-Website -Name 'Default Web Site' -ErrorAction SilentlyContinue }
    try { Set-ItemProperty 'IIS:\Sites\Default Web Site' -Name serverAutoStart -Value $false -ErrorAction SilentlyContinue } catch {}
    Write-Ok 'Default Web Site stopped (port 80 released)'
}

# ------------------------------------------------------------------
# 2) URL Rewrite module
# ------------------------------------------------------------------
$rewriteDll = Join-Path $env:windir 'System32\inetsrv\rewrite.dll'
if (-not (Test-Path $rewriteDll)) {
    Write-Step 'Installing IIS URL Rewrite Module'
    $msi = $RewriteMsiPath
    if (-not $msi -or -not (Test-Path $msi)) {
        $msi = Join-Path $env:TEMP 'rewrite_amd64_en-US.msi'
        Download-File -Url 'https://download.microsoft.com/download/1/2/8/128E2E22-C1B9-44A4-BE2A-5859ED1D4592/rewrite_amd64_en-US.msi' -OutFile $msi
    }
    $p = Start-Process -FilePath 'msiexec.exe' -ArgumentList @('/i', "`"$msi`"", '/qn', '/norestart') -Wait -PassThru
    if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010) { throw "نصب URL Rewrite ناموفق بود (exit code $($p.ExitCode)). فایل MSI را دستی نصب کنید." }
    if (-not (Test-Path $rewriteDll)) { throw 'URL Rewrite بعد از نصب پیدا نشد؛ لطفاً نصب را بررسی کنید.' }
    Write-Ok 'URL Rewrite installed'
} else {
    Write-Ok 'URL Rewrite already installed'
}

# ------------------------------------------------------------------
# 3) VC++ runtime (needed by official PHP builds)
# ------------------------------------------------------------------
if (-not (Test-Path (Join-Path $env:windir 'System32\vcruntime140.dll'))) {
    Write-Step 'Installing Visual C++ Redistributable (x64)'
    $vc = Join-Path $env:TEMP 'vc_redist.x64.exe'
    Download-File -Url 'https://aka.ms/vs/17/release/vc_redist.x64.exe' -OutFile $vc
    $p = Start-Process -FilePath $vc -ArgumentList @('/install', '/quiet', '/norestart') -Wait -PassThru
    if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010 -and $p.ExitCode -ne 1638) {
        throw "نصب VC++ Redistributable ناموفق بود (exit code $($p.ExitCode))."
    }
    Write-Ok 'VC++ Redistributable installed'
}

# ------------------------------------------------------------------
# 4) PHP 8.4 NTS x64
# ------------------------------------------------------------------
Write-Step "Preparing PHP $PhpVersion (NTS x64) in $PhpDir"
$phpExe = Join-Path $PhpDir 'php.exe'
$phpCgi = Join-Path $PhpDir 'php-cgi.exe'

if (-not (Test-Path $phpCgi)) {
    $zip = $PhpZipPath
    if (-not $zip -or -not (Test-Path $zip)) {
        $listingUrl = "https://windows.php.net/downloads/releases/"
        $html = (Invoke-WebRequest -Uri $listingUrl -UseBasicParsing -TimeoutSec 60).Content
        $pattern = "php-" + [regex]::Escape($PhpVersion) + "\.\d+-nts-Win32-vs17-x64\.zip"
        $foundZips = [regex]::Matches($html, $pattern) | ForEach-Object { $_.Value } | Select-Object -Unique
        if (-not $foundZips) { throw "نسخه‌ای از PHP $PhpVersion NTS x64 پیدا نشد. فایل ZIP را دستی دانلود کرده و با -PhpZipPath بدهید." }
        $zipName = ($foundZips | Sort-Object -Descending | Select-Object -First 1)
        $zip = Join-Path $env:TEMP $zipName
        $zipUrl = $listingUrl.TrimEnd('/') + '/' + $zipName
        Download-File -Url $zipUrl -OutFile $zip
    }
    if (Test-Path $PhpDir) { Remove-Item $PhpDir -Recurse -Force -ErrorAction SilentlyContinue }
    Expand-ZipArchiveCompat -ZipPath $zip -Destination $PhpDir
    Write-Ok "PHP extracted to $PhpDir"
} else {
    Write-Ok "PHP already present at $PhpDir"
}

# php.ini
$iniPath = Join-Path $PhpDir 'php.ini'
$prodIni = Join-Path $PhpDir 'php.ini-production'
if (-not (Test-Path $iniPath)) {
    Copy-Item $prodIni $iniPath -Force
}
$ini = Get-Content -Path $iniPath -Raw -Encoding UTF8

function Set-PhpDirective {
    param([string]$Content, [string]$Key, [string]$Value)
    $escapedKey = [regex]::Escape($Key)
    $line = "$Key = $Value"
    if ($Content -match "(?m)^\s*;?\s*$escapedKey\s*=.*$") {
        return [regex]::Replace($Content, "(?m)^\s*;?\s*$escapedKey\s*=.*$", $line)
    }
    return $Content.TrimEnd() + "`r`n" + $line + "`r`n"
}

$directives = @{
    'extension_dir'                  = '"ext"'
    'extension'                      = 'pdo_mysql'   # special-cased below
    'upload_max_filesize'            = '12M'
    'post_max_size'                  = '16M'
    'memory_limit'                   = '256M'
    'max_execution_time'             = '60'
    'max_input_time'                 = '60'
    'max_input_vars'                 = '3000'
    'date.timezone'                  = 'Asia/Tehran'
    'expose_php'                     = 'Off'
    'display_errors'                 = 'Off'
    'log_errors'                     = 'On'
    'error_log'                      = '"' + (Join-Path $PhpDir 'logs\php_errors.log') + '"'
    'cgi.fix_pathinfo'               = '0'
    'cgi.force_redirect'             = '0'
    'fastcgi.impersonate'            = '1'
    'opcache.enable'                 = '1'
    'opcache.enable_cli'             = '0'
    'opcache.memory_consumption'     = '128'
    'opcache.interned_strings_buffer'= '16'
    'opcache.max_accelerated_files'  = '20000'
    'opcache.validate_timestamps'    = '1'
    'realpath_cache_size'            = '4096K'
    'realpath_cache_ttl'             = '600'
}
foreach ($key in $directives.Keys) {
    if ($key -eq 'extension') { continue }
    $ini = Set-PhpDirective -Content $ini -Key $key -Value $directives[$key]
}

$extensions = @('pdo_mysql', 'pdo_sqlite', 'sqlite3', 'mbstring', 'openssl', 'curl', 'fileinfo', 'dom', 'xml', 'xmlwriter', 'xmlreader', 'simplexml', 'ctype', 'tokenizer', 'bcmath', 'opcache', 'zip')
foreach ($ext in $extensions) {
    $dll = Join-Path (Join-Path $PhpDir 'ext') ("php_$ext.dll")
    if (Test-Path $dll) {
        if ($ini -notmatch "(?m)^\s*extension\s*=\s*$([regex]::Escape($ext))\s*$") {
            # remove commented duplicate then add enabled line
            $ini = [regex]::Replace($ini, "(?m)^\s*;\s*extension\s*=\s*$([regex]::Escape($ext))\s*$", "extension=$ext")
            if ($ini -notmatch "(?m)^\s*extension\s*=\s*$([regex]::Escape($ext))\s*$") {
                $ini = $ini.TrimEnd() + "`r`nextension=$ext`r`n"
            }
        }
    } else {
        Write-Warn2 "PHP extension DLL not found, skipped: $ext"
    }
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($iniPath, $ini, $utf8NoBom)
New-Item -ItemType Directory -Path (Join-Path $PhpDir 'logs') -Force | Out-Null
Write-Ok "php.ini configured ($iniPath)"

# Permissions for IIS to execute PHP
& icacls.exe $PhpDir /grant 'IIS_IUSRS:(OI)(CI)RX' 'IUSR:(OI)(CI)RX' /T /C /Q | Out-Null

# ------------------------------------------------------------------
# 5) Register FastCGI + handler + URL Rewrite server variables
# ------------------------------------------------------------------
Write-Step 'Registering PHP FastCGI handler in IIS'
Register-PhpFastCgi -PhpDir $PhpDir

# Restart IIS so handler/extension changes take effect
Write-Step 'Restarting IIS (W3SVC)'
Restart-Service W3SVC -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# Report PHP version + loaded modules
Write-Step 'Verifying PHP'
& $phpExe -v | Select-Object -First 1
& $phpExe -m | Where-Object { $_ -match 'pdo_mysql|mbstring|openssl|curl|fileinfo|opcache|zip|bcmath' } | ForEach-Object { Write-Host "  module: $_" }

Write-Ok 'IIS + PHP setup completed'
