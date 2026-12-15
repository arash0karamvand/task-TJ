<#
.SYNOPSIS
    ساخت بستهٔ انتشار IIS روی ویندوز (نیاز به PHP 8.4، Composer و Node.js روی سیستم بیلد)
.EXAMPLE
    .\build-release.ps1 -OutputZip C:\temp\takhtjamshid-iis.zip
#>
param(
    [string]$OutputZip = '',
    [string]$PhpExe = 'php',
    [string]$ComposerExe = 'composer',
    [string]$NpmExe = 'npm.cmd'
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not $OutputZip) { $OutputZip = Join-Path $root 'release\takhtjamshid-iis.zip' }
$stage = Join-Path $root '.runtime\release-staging'
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path (Join-Path $stage 'backend'), (Join-Path $stage 'scripts\windows'), (Join-Path $stage 'docs') -Force | Out-Null

Write-Host '==> Copying backend files' -ForegroundColor Cyan
$excludeDirs = @('vendor', 'tests', 'node_modules', '.git', '.idea')
$excludeFiles = @('.env', 'phpunit.xml', '.phpunit.result.cache')
Get-ChildItem -Path (Join-Path $root 'backend') -Force | ForEach-Object {
    if ($excludeDirs -contains $_.Name) { return }
    if ($excludeFiles -contains $_.Name) { return }
    if ($_.Name -eq 'storage' -or $_.Name -eq 'bootstrap') {
        Copy-Item $_.FullName (Join-Path $stage 'backend') -Recurse -Force
        return
    }
    Copy-Item $_.FullName (Join-Path $stage 'backend') -Recurse -Force
}
# clean runtime dirs
foreach ($rel in @('storage\logs','storage\framework\cache','storage\framework\sessions','storage\framework\views','storage\app\private','storage\app\public')) {
    $p = Join-Path $stage "backend\$rel"
    if (Test-Path $p) { Get-ChildItem $p -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue }
    New-Item -ItemType Directory -Path $p -Force | Out-Null
}
$cache = Join-Path $stage 'backend\bootstrap\cache'
if (Test-Path $cache) { Get-ChildItem $cache -Filter '*.php' | Remove-Item -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Path $cache -Force | Out-Null
Get-ChildItem -Path (Join-Path $root 'backend\database') -Filter '*.sqlite*' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue

Write-Host '==> Composer install (no-dev)' -ForegroundColor Cyan
Push-Location (Join-Path $stage 'backend')
try {
    & $ComposerExe install --no-dev --no-interaction --no-progress --prefer-dist --no-scripts --no-autoloader | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'composer install failed' }
    & $ComposerExe dump-autoload --no-dev --optimize --classmap-authoritative --no-scripts | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'composer dump-autoload failed' }
    & $PhpExe artisan package:discover --ansi | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'artisan package:discover failed' }
} finally { Pop-Location }

Write-Host '==> Building React SPA (base /, API /api)' -ForegroundColor Cyan
Push-Location (Join-Path $root 'frontend')
try {
    $env:VITE_BASE_PATH = '/'
    $env:VITE_API_BASE = '/api'
    & $NpmExe run build | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'npm run build failed' }
} finally {
    Remove-Item Env:VITE_BASE_PATH -ErrorAction SilentlyContinue
    Remove-Item Env:VITE_API_BASE -ErrorAction SilentlyContinue
    Pop-Location
}
$pub = Join-Path $stage 'backend\public'
if (Test-Path (Join-Path $pub 'assets')) { Remove-Item (Join-Path $pub 'assets') -Recurse -Force }
Copy-Item (Join-Path $root 'frontend\dist\*') $pub -Recurse -Force
Copy-Item (Join-Path $root 'scripts\windows\*') (Join-Path $stage 'scripts\windows') -Force
Copy-Item (Join-Path $root 'docs\IIS.md') (Join-Path $stage 'docs\IIS.md') -Force
Copy-Item (Join-Path $root 'README.md') (Join-Path $stage 'README.md') -Force
Copy-Item (Join-Path $root 'backend\.env.iis.example') (Join-Path $stage '.env.iis.example') -Force

$outDir = Split-Path -Parent $OutputZip
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
if (Test-Path $OutputZip) { Remove-Item $OutputZip -Force }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $OutputZip -CompressionLevel Optimal
Write-Host "Release package created: $OutputZip" -ForegroundColor Green
