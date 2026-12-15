<#
.SYNOPSIS
    استقرار / به‌روزرسانی Laravel + React روی IIS (ساخت App Pool و Site، تنظیم .env، مجوزها، مهاجرت‌ها و کش)
.EXAMPLE
    .\deploy-iis.ps1 -InstallDir C:\takhtjamshid -DbPassword '...' -EnableHttps
#>
param(
    [string]$InstallDir = 'C:\takhtjamshid',
    [string]$SiteName = 'takhtjamshid',
    [string]$AppPoolName = 'takhtjamshid',
    [string]$HostName = $env:COMPUTERNAME,
    [int]$Port = 80,
    [string]$PhpDir = 'C:\PHP',
    [string]$DbHost = '127.0.0.1',
    [int]$DbPort = 3306,
    [string]$DbName = 'takhtjamshid',
    [string]$DbUser = 'takhtjamshid',
    [string]$DbPassword = '',
    [string]$EnvSource = '',
    [string]$OwnerName = 'مدیرعامل',
    [string]$OwnerEmail = '',
    [string]$OwnerPassword = '',
    [switch]$EnableHttps,
    [switch]$SeedDemoData
)

. (Join-Path $PSScriptRoot 'common.ps1')
Assert-Administrator
Import-Module WebAdministration

$backend = Join-Path $InstallDir 'backend'
$public = Join-Path $backend 'public'
$phpExe = Join-Path $PhpDir 'php.exe'
$envPath = Join-Path $backend '.env'

if (-not (Test-Path (Join-Path $public 'index.php'))) { throw "سایت در $public پیدا نشد. ابتدا بستهٔ انتشار را در $InstallDir استخراج کنید." }
if (-not (Test-Path (Join-Path $public 'web.config'))) { throw "فایل web.config در $public پیدا نشد." }
if (-not (Test-Path $phpExe)) { throw "PHP در $PhpDir پیدا نشد. ابتدا install-iis-php.ps1 را اجرا کنید." }
if (-not $HostName) { $HostName = $env:COMPUTERNAME }

# ------------------------------------------------------------------
# 1) .env
# ------------------------------------------------------------------
Write-Step 'Configuring backend .env'
if (-not (Test-Path $envPath)) {
    if ($EnvSource -and (Test-Path $EnvSource)) {
        Copy-Item $EnvSource $envPath -Force
    } elseif (Test-Path (Join-Path $backend '.env.iis.example')) {
        Copy-Item (Join-Path $backend '.env.iis.example') $envPath -Force
    } elseif (Test-Path (Join-Path $InstallDir '.env.iis.example')) {
        Copy-Item (Join-Path $InstallDir '.env.iis.example') $envPath -Force
    } else {
        throw "فایل .env در $envPath وجود ندارد و نمونهٔ .env.iis.example هم پیدا نشد."
    }
    Write-Ok ".env created from template"
}

if (-not $DbPassword) {
    $existingPass = Get-EnvValue -Path $envPath -Key 'DB_PASSWORD'
    if ($existingPass -and $existingPass -notmatch 'CHANGE_ME') {
        $DbPassword = $existingPass
    } else {
        throw 'رمز پایگاه‌داده (DbPassword) را مشخص کنید.'
    }
}

$appUrl = if ($EnableHttps) { "https://$HostName" } elseif ($Port -eq 80) { "http://$HostName" } else { "http://$HostName`:$Port" }
Set-EnvValue -Path $envPath -Key 'APP_ENV' -Value 'production'
Set-EnvValue -Path $envPath -Key 'APP_DEBUG' -Value 'false'
Set-EnvValue -Path $envPath -Key 'APP_TIMEZONE' -Value 'Asia/Tehran'
Set-EnvValue -Path $envPath -Key 'APP_URL' -Value $appUrl
Set-EnvValue -Path $envPath -Key 'APP_LOCALE' -Value 'fa'
Set-EnvValue -Path $envPath -Key 'LOG_CHANNEL' -Value 'daily'
Set-EnvValue -Path $envPath -Key 'LOG_LEVEL' -Value 'warning'
Set-EnvValue -Path $envPath -Key 'DB_CONNECTION' -Value 'mysql'
Set-EnvValue -Path $envPath -Key 'DB_HOST' -Value $DbHost
Set-EnvValue -Path $envPath -Key 'DB_PORT' -Value "$DbPort"
Set-EnvValue -Path $envPath -Key 'DB_DATABASE' -Value $DbName
Set-EnvValue -Path $envPath -Key 'DB_USERNAME' -Value $DbUser
Set-EnvValue -Path $envPath -Key 'DB_PASSWORD' -Value $DbPassword
Set-EnvValue -Path $envPath -Key 'SESSION_DRIVER' -Value 'database'
Set-EnvValue -Path $envPath -Key 'CACHE_STORE' -Value 'database'
Set-EnvValue -Path $envPath -Key 'QUEUE_CONNECTION' -Value 'database'
Set-EnvValue -Path $envPath -Key 'FILESYSTEM_DISK' -Value 'local'
Write-Ok "Environment configured (APP_URL=$appUrl)"

# Generate APP_KEY if empty
$appKey = Get-EnvValue -Path $envPath -Key 'APP_KEY'
if (-not $appKey) {
    Push-Location $backend
    try {
        & $phpExe artisan key:generate --force | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'تولید APP_KEY ناموفق بود.' }
    } finally { Pop-Location }
    Write-Ok 'APP_KEY generated'
}

# ------------------------------------------------------------------
# 2) Writable directories + ACLs
# ------------------------------------------------------------------
Write-Step 'Preparing storage directories and permissions'
$dirs = @(
    (Join-Path $backend 'storage\app\private'),
    (Join-Path $backend 'storage\app\public'),
    (Join-Path $backend 'storage\framework\cache\data'),
    (Join-Path $backend 'storage\framework\sessions'),
    (Join-Path $backend 'storage\framework\views'),
    (Join-Path $backend 'storage\logs'),
    (Join-Path $backend 'bootstrap\cache'),
    (Join-Path $InstallDir 'logs'),
    (Join-Path $InstallDir 'certs')
)
foreach ($d in $dirs) { New-Item -ItemType Directory -Path $d -Force | Out-Null }

$poolIdentity = "IIS AppPool\$AppPoolName"
$rxIds = @('IIS_IUSRS', 'IUSR', $poolIdentity)
foreach ($id in $rxIds) {
    & icacls.exe $backend /grant "${id}:(OI)(CI)RX" /T /C /Q | Out-Null
}
foreach ($writable in @((Join-Path $backend 'storage'), (Join-Path $backend 'bootstrap\cache'))) {
    foreach ($id in $rxIds) {
        & icacls.exe $writable /grant "${id}:(OI)(CI)M" /T /C /Q | Out-Null
    }
}
Write-Ok 'ACLs applied (Modify on storage & bootstrap/cache)'

# ------------------------------------------------------------------
# 3) IIS App Pool + Site
# ------------------------------------------------------------------
Write-Step 'Configuring IIS application pool and site'
$defaultSite = Get-Website -Name 'Default Web Site' -ErrorAction SilentlyContinue
if ($defaultSite -and $SiteName -ne 'Default Web Site') {
    if ($defaultSite.State -eq 'Started') { Stop-Website -Name 'Default Web Site' -ErrorAction SilentlyContinue }
    try { Set-ItemProperty 'IIS:\Sites\Default Web Site' -Name serverAutoStart -Value $false -ErrorAction SilentlyContinue } catch {}
}

if (-not (Test-Path "IIS:\AppPools\$AppPoolName")) {
    New-WebAppPool -Name $AppPoolName | Out-Null
    Write-Ok "App pool $AppPoolName created"
}
Set-ItemProperty "IIS:\AppPools\$AppPoolName" -Name managedRuntimeVersion -Value ''
Set-ItemProperty "IIS:\AppPools\$AppPoolName" -Name enable32BitAppOnWin64 -Value $false
try { Set-ItemProperty "IIS:\AppPools\$AppPoolName" -Name startMode -Value 'AlwaysRunning' } catch {}
try { Set-ItemProperty "IIS:\AppPools\$AppPoolName" -Name autoStart -Value $true } catch {}

$site = Get-Website -Name $SiteName -ErrorAction SilentlyContinue
if (-not $site) {
    New-Website -Name $SiteName -PhysicalPath $public -ApplicationPool $AppPoolName -Port $Port | Out-Null
    Write-Ok "Website $SiteName created on port $Port"
} else {
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name physicalPath -Value $public
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name applicationPool -Value $AppPoolName
    Write-Ok "Website $SiteName updated"
}
try { Set-ItemProperty "IIS:\Sites\$SiteName" -Name serverAutoStart -Value $true } catch {}

if (-not (Get-WebBinding -Name $SiteName -Protocol 'http' -Port $Port -ErrorAction SilentlyContinue)) {
    New-WebBinding -Name $SiteName -Protocol 'http' -Port $Port -IPAddress '*' | Out-Null
}

# Anonymous authentication uses the application pool identity
Set-WebConfigurationProperty -PSPath "IIS:\Sites\$SiteName" -Filter 'system.webServer/security/authentication/anonymousAuthentication' -Name 'enabled' -Value $true -ErrorAction SilentlyContinue
Set-WebConfigurationProperty -PSPath "IIS:\Sites\$SiteName" -Filter 'system.webServer/security/authentication/anonymousAuthentication' -Name 'userName' -Value '' -ErrorAction SilentlyContinue
Set-WebConfigurationProperty -PSPath "IIS:\Sites\$SiteName" -Filter 'system.webServer/security/authentication/basicAuthentication' -Name 'enabled' -Value $false -ErrorAction SilentlyContinue
Set-WebConfigurationProperty -PSPath "IIS:\Sites\$SiteName" -Filter 'system.webServer/security/authentication/windowsAuthentication' -Name 'enabled' -Value $false -ErrorAction SilentlyContinue

Register-PhpFastCgi -PhpDir $PhpDir

Ensure-FirewallPort -Port $Port -RuleName "TakhtJamshid HTTP $Port"
try { Set-Service -Name W3SVC -StartupType Automatic } catch {}

# ------------------------------------------------------------------
# 4) Migrations, optional seed, optimize
# ------------------------------------------------------------------
Write-Step 'Running Laravel migrations / cache'
Push-Location $backend
try {
    & $phpExe artisan optimize:clear | Out-Host
    & $phpExe artisan migrate --force | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'اجرای مهاجرت‌ها ناموفق بود.' }

    $ownerCount = (& $phpExe -r 'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\User::where("role", "owner")->count();' 2>$null | Out-String).Trim()

    if ($SeedDemoData) {
        $userCount = (& $phpExe -r 'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\User::count();' 2>$null | Out-String).Trim()
        if ($userCount -eq '0') {
            Write-Step 'SeedDemoData enabled — seeding demo data (testing only)'
            & $phpExe artisan db:seed --force | Out-Host
            if ($LASTEXITCODE -ne 0) { throw 'درج داده‌های نمونه ناموفق بود.' }
        } else {
            Write-Ok "Database already has users ($userCount) — demo seed skipped"
        }
    } elseif ($ownerCount -eq '0') {
        if (-not $OwnerEmail -or -not $OwnerPassword) {
            throw 'برای راه‌اندازی تولیدی باید ایمیل و رمز مدیرعامل با -OwnerEmail و -OwnerPassword مشخص شود.'
        }
        Write-Step "Initializing production base (roles, departments, owner $OwnerEmail) — no demo data"
        $env:INITIAL_OWNER_NAME = $OwnerName
        $env:INITIAL_OWNER_EMAIL = $OwnerEmail
        $env:INITIAL_OWNER_PASSWORD = $OwnerPassword
        try {
            & $phpExe artisan app:init-production --no-interaction | Out-Host
            if ($LASTEXITCODE -ne 0) { throw 'راه‌اندازی اولیهٔ محیط اجرا ناموفق بود.' }
        } finally {
            Remove-Item Env:INITIAL_OWNER_NAME -ErrorAction SilentlyContinue
            Remove-Item Env:INITIAL_OWNER_EMAIL -ErrorAction SilentlyContinue
            Remove-Item Env:INITIAL_OWNER_PASSWORD -ErrorAction SilentlyContinue
        }
    } else {
        Write-Ok 'Production owner already exists — initial data step skipped'
    }

    & $phpExe artisan optimize | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'ساخت کش‌های Laravel ناموفق بود.' }
} finally {
    Pop-Location
}

# Files created by artisan (cache/logs) must remain writable by IIS
foreach ($writable in @((Join-Path $backend 'storage'), (Join-Path $backend 'bootstrap\cache'))) {
    foreach ($id in $rxIds) {
        & icacls.exe $writable /grant "${id}:(OI)(CI)M" /T /C /Q | Out-Null
    }
}

# ------------------------------------------------------------------
# 5) HTTPS (internal self-signed by default)
# ------------------------------------------------------------------
if ($EnableHttps) {
    & (Join-Path $PSScriptRoot 'setup-https.ps1') -SiteName $SiteName -HostName $HostName -CertDir (Join-Path $InstallDir 'certs') -EnvPath $envPath
    $appUrl = "https://$HostName"
    Push-Location $backend
    try {
        & $phpExe artisan optimize:clear | Out-Host
        & $phpExe artisan optimize | Out-Host
    } finally { Pop-Location }
}

# ------------------------------------------------------------------
# 6) Start app pool & site
# ------------------------------------------------------------------
Write-Step 'Starting application pool and website'
try {
    if (-not (Test-Path "IIS:\AppPools\$AppPoolName") -or (Get-WebAppPoolState -Name $AppPoolName).Value -ne 'Started') {
        Start-WebAppPool -Name $AppPoolName -ErrorAction SilentlyContinue
    }
} catch {}
if ((Get-Website -Name $SiteName).State -ne 'Started') { Start-Website -Name $SiteName }
Restart-WebAppPool -Name $AppPoolName -ErrorAction SilentlyContinue
Write-Ok 'Application pool and website are running'

Write-Host ''
Write-Host 'Deployment completed.' -ForegroundColor Green
if ($EnableHttps) {
    Write-Host "  URL: https://$HostName/"
} elseif ($Port -eq 80) {
    Write-Host "  URL: http://$HostName/"
} else {
    Write-Host "  URL: http://$HostName`:$Port/"
}
Write-Host "  Site: $SiteName | Physical path: $public | App pool: $AppPoolName"
