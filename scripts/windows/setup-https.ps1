<#
.SYNOPSIS
    فعال‌سازی HTTPS داخلی برای سایت IIS (گواهی self-signed یا گواهی موجود)
#>
param(
    [Parameter(Mandatory = $true)][string]$SiteName,
    [string]$HostName = $env:COMPUTERNAME,
    [string]$CommonName = '',
    [string]$CertThumbprint = '',
    [string]$CertDir = 'C:\takhtjamshid\certs',
    [string]$EnvPath = '',
    [switch]$DontTrustOnServer
)

. (Join-Path $PSScriptRoot 'common.ps1')
Assert-Administrator
Import-Module WebAdministration

if (-not $CommonName) { $CommonName = $HostName }
if (-not $HostName) { $HostName = $env:COMPUTERNAME }
if (-not (Test-Path $CertDir)) { New-Item -ItemType Directory -Path $CertDir -Force | Out-Null }

$isIp = $HostName -match '^\d{1,3}(\.\d{1,3}){3}$'

if (-not $CertThumbprint) {
    Write-Step "Creating self-signed certificate for $HostName"
    $dnsList = @()
    if (-not $isIp) { $dnsList += $HostName }
    if ($env:COMPUTERNAME -and ($dnsList -notcontains $env:COMPUTERNAME)) { $dnsList += $env:COMPUTERNAME }

    if ($isIp) {
        $san = "IPAddress=$HostName"
        foreach ($d in $dnsList) { $san += "&DNS=$d" }
        $cert = New-SelfSignedCertificate `
            -Type SSLServerAuthentication `
            -Subject "CN=$CommonName" `
            -TextExtension @("2.5.29.17={text}$san") `
            -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 `
            -KeyExportPolicy Exportable -KeyUsage 'DigitalSignature, KeyEncipherment' `
            -CertStoreLocation 'Cert:\LocalMachine\My' `
            -FriendlyName 'TakhtJamshid IIS'
    } else {
        $cert = New-SelfSignedCertificate `
            -Type SSLServerAuthentication `
            -Subject "CN=$CommonName" `
            -DnsName $dnsList `
            -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 `
            -KeyExportPolicy Exportable -KeyUsage 'DigitalSignature, KeyEncipherment' `
            -CertStoreLocation 'Cert:\LocalMachine\My' `
            -FriendlyName 'TakhtJamshid IIS'
    }
    $CertThumbprint = $cert.Thumbprint
    Write-Ok "Certificate created (thumbprint: $CertThumbprint)"
} else {
    $cert = Get-Item "Cert:\LocalMachine\My\$CertThumbprint" -ErrorAction SilentlyContinue
    if (-not $cert) { throw "گواهی با thumbprint $CertThumbprint در Cert:\LocalMachine\My پیدا نشد." }
    Write-Ok "Using existing certificate $CertThumbprint"
}

# Export public certificate (.cer) so client machines can trust it
$cerPath = Join-Path $CertDir 'takhtjamshid-iis.cer'
if (Test-Path $cerPath) { Remove-Item $cerPath -Force }
Export-Certificate -Cert $cert -FilePath $cerPath -Type CERT | Out-Null
Write-Ok "Public certificate exported: $cerPath"

if (-not $DontTrustOnServer) {
    try {
        Import-Certificate -FilePath $cerPath -CertStoreLocation 'Cert:\LocalMachine\Root' | Out-Null
        Write-Ok 'Certificate imported into LocalMachine\Root (trusted on this server)'
    } catch {
        Write-Warn2 "Import to Trusted Root failed: $($_.Exception.Message)"
    }
}

# Bind HTTPS 443 to the site
$existing = Get-WebBinding -Name $SiteName -Protocol 'https' -Port 443 -ErrorAction SilentlyContinue
if ($existing) {
    Remove-WebBinding -Name $SiteName -Protocol 'https' -Port 443 -ErrorAction SilentlyContinue
}
New-WebBinding -Name $SiteName -Protocol 'https' -Port 443 -SslFlags 0 | Out-Null

# Register certificate for 0.0.0.0:443
& netsh.exe http delete sslcert ipport=0.0.0.0:443 2>$null | Out-Null
$appId = '{4dc3e181-e14b-4a21-b022-59fc669b0914}'
$netshOut = & netsh.exe http add sslcert ipport=0.0.0.0:443 "certhash=$CertThumbprint" "appid=$appId" certstorename=MY 2>&1
if ($LASTEXITCODE -ne 0) { throw "Failed to bind SSL certificate: $netshOut" }
Write-Ok 'HTTPS binding configured on port 443'

Ensure-FirewallPort -Port 443 -RuleName 'TakhtJamshid HTTPS 443'

if ($EnvPath -and (Test-Path $EnvPath)) {
    $urlHost = $HostName
    Set-EnvValue -Path $EnvPath -Key 'APP_URL' -Value "https://$urlHost"
    Write-Ok "APP_URL updated to https://$urlHost"
}

Write-Host ''
Write-Host 'HTTPS internal is ready.' -ForegroundColor Green
Write-Host "  URL: https://$HostName/"
Write-Host "  Certificate file for client machines: $cerPath"
Write-Host '  On client PCs: double-click the .cer file → Install Certificate → Local Machine → Trusted Root Certification Authorities.'
