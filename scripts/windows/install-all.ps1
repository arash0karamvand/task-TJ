<#
.SYNOPSIS
    نصب کامل و یک‌مرحله‌ای سامانه روی Windows Server + IIS (اجرا با Run as Administrator)
.DESCRIPTION
    مراحل: استخراج بستهٔ انتشار → نصب IIS/PHP/URL Rewrite → نصب MySQL → استقرار Laravel/SPA → HTTPS داخلی → ثبت اجرای خودکار در بوت
.EXAMPLE
    .\install-all.ps1 -ReleaseZip C:\temp\takhtjamshid-iis.zip -EnableHttps
#>
param(
    [string]$ReleaseZip = '',
    [string]$InstallDir = 'C:\takhtjamshid',
    [string]$SiteName = 'takhtjamshid',
    [string]$AppPoolName = 'takhtjamshid',
    [string]$HostName = $env:COMPUTERNAME,
    [string]$PhpDir = 'C:\PHP',
    [string]$PhpVersion = '8.4',
    [string]$PhpZipPath = '',
    [string]$RewriteMsiPath = '',
    [string]$MySqlDir = 'C:\mysql',
    [string]$MySqlZipPath = '',
    [string]$MySqlVersion = '8.4.3',
    [string]$MySqlService = 'MySQL84',
    [int]$DbPort = 3306,
    [string]$DbName = 'takhtjamshid',
    [string]$DbUser = 'takhtjamshid',
    [string]$DbPassword = '',
    [string]$MySqlRootPassword = '',
    [string]$OwnerName = 'مدیرعامل',
    [string]$OwnerEmail = '',
    [string]$OwnerPassword = '',
    [switch]$SkipHttps,
    [switch]$SeedDemoData
)

. (Join-Path $PSScriptRoot 'common.ps1')
Assert-Administrator

if (-not $HostName) { $HostName = $env:COMPUTERNAME }
if (-not $SeedDemoData -and (-not $OwnerEmail -or -not $OwnerPassword)) {
    throw 'برای نصب تولیدی، ایمیل و رمز مدیرعامل را با -OwnerEmail و -OwnerPassword مشخص کنید (یا برای تست دمو از -SeedDemoData استفاده کنید).'
}
if (-not $DbPassword) { $DbPassword = New-RandomPassword 24 }
if (-not $MySqlRootPassword) { $MySqlRootPassword = New-RandomPassword 24 }

# 1) Extract release package
Write-Step "Preparing installation directory $InstallDir"
New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
if ($ReleaseZip) {
    if (-not (Test-Path $ReleaseZip)) { throw "بستهٔ انتشار پیدا نشد: $ReleaseZip" }
    Write-Step "Extracting $ReleaseZip"
    Expand-ZipArchiveCompat -ZipPath $ReleaseZip -Destination $InstallDir
} elseif (-not (Test-Path (Join-Path $InstallDir 'backend\artisan'))) {
    throw "در $InstallDir فایل‌های برنامه پیدا نشد. پارامتر -ReleaseZip را مشخص کنید."
}
if (-not (Test-Path (Join-Path $InstallDir 'backend\artisan'))) { throw 'ساختار بستهٔ انتشار صحیح نیست (backend\artisan پیدا نشد).' }

# 2) IIS + PHP + URL Rewrite
& (Join-Path $PSScriptRoot 'install-iis-php.ps1') -PhpDir $PhpDir -PhpVersion $PhpVersion -PhpZipPath $PhpZipPath -RewriteMsiPath $RewriteMsiPath

# 3) MySQL
$infoFile = Join-Path $InstallDir 'logs\mysql-service.txt'
& (Join-Path $PSScriptRoot 'install-mysql.ps1') `
    -MySqlDir $MySqlDir -MySqlVersion $MySqlVersion -MySqlZipPath $MySqlZipPath `
    -ServiceName $MySqlService -Port $DbPort -Database $DbName -DbUser $DbUser `
    -DbPassword $DbPassword -RootPassword $MySqlRootPassword -InfoFile $infoFile
$resolvedMySqlService = $MySqlService
if (Test-Path $infoFile) { $resolvedMySqlService = (Get-Content $infoFile | Select-Object -First 1).Trim() }

# 4) Deploy Laravel + React site
$deployArgs = @{
    InstallDir  = $InstallDir
    SiteName    = $SiteName
    AppPoolName = $AppPoolName
    HostName    = $HostName
    PhpDir      = $PhpDir
    DbPort      = $DbPort
    DbName      = $DbName
    DbUser      = $DbUser
    DbPassword  = $DbPassword
    OwnerName   = $OwnerName
    OwnerEmail  = $OwnerEmail
    OwnerPassword = $OwnerPassword
    SeedDemoData = [bool]$SeedDemoData
}
if (-not $SkipHttps) { $deployArgs['EnableHttps'] = $true }
& (Join-Path $PSScriptRoot 'deploy-iis.ps1') @deployArgs

# 5) Startup task (auto-run at boot)
& (Join-Path $PSScriptRoot 'register-startup.ps1') -InstallDir $InstallDir -SiteName $SiteName -AppPoolName $AppPoolName -MySqlService $resolvedMySqlService -MySqlPort $DbPort

# 6) Summary + credentials file (admin only)
$credsFile = Join-Path $InstallDir 'logs\install-credentials.txt'
$url = if ($SkipHttps) { if ($HostName) { "http://$HostName/" } else { 'http://<server>/' } } else { "https://$HostName/" }
$lines = @(
    "Install date: $(Get-Date -Format s)",
    "URL: $url",
    "Install dir: $InstallDir",
    "Site: $SiteName | AppPool: $AppPoolName",
    "MySQL service: $resolvedMySqlService | port: $DbPort",
    "DB name: $DbName",
    "DB user: $DbUser",
    "DB password: $DbPassword",
    "MySQL root password: $MySqlRootPassword",
    "Certificate file (for clients): $(Join-Path $InstallDir 'certs\takhtjamshid-iis.cer')"
)
if ($SeedDemoData) {
    $lines += "Demo mode: enabled (-SeedDemoData). Demo accounts password: password — testing only!"
} else {
    $lines += "Owner (مدیرعامل) email: $OwnerEmail"
    $lines += "Owner (مدیرعامل) password: $OwnerPassword"
    $lines += "No demo users/tasks were created. Create managers/employees from the admin panel."
}
[System.IO.File]::WriteAllLines($credsFile, [string[]]$lines, (New-Object System.Text.UTF8Encoding($false)))
& icacls.exe $credsFile /inheritance:r /grant:r 'Administrators:F' 'SYSTEM:F' | Out-Null

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host ' Installation completed successfully' -ForegroundColor Green
Write-Host " URL: $url"
Write-Host " Credentials (admin-only file): $credsFile"
Write-Host '============================================================'
