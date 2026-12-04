param([int]$PollSeconds = 5)
$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$python = Join-Path $backend '.venv\Scripts\python.exe'
$basePython = 'C:\Program Files\Python311\python.exe'
$port = 8000
$child = $null
$boundIp = $null

if ($env:COMPUTERNAME -ine 'SARAN') { throw 'Run this launcher locally on Victus only.' }
if (-not (Test-Path -LiteralPath $python)) { throw "Victus venv missing: $python" }

function Get-TrustedWifi {
    $adapter = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
        Where-Object { $_.Name -eq 'Wi-Fi' -and $_.NetworkInterfaceType -eq 'Wireless80211' -and $_.OperationalStatus -eq 'Up' } |
        Select-Object -First 1
    if (-not $adapter) { return $null }
    $properties = $adapter.GetIPProperties()
    $gateway = $properties.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | Select-Object -First 1
    if (-not $gateway) { return $null }
    $address = $properties.UnicastAddresses | Where-Object {
        $_.Address.AddressFamily -eq 'InterNetwork' -and $_.PrefixLength -ge 8 -and $_.PrefixLength -le 30 -and
        -not $_.Address.IsIPv6LinkLocal -and $_.Address.ToString() -notmatch '^(127|169\.254)\.'
    } | Select-Object -First 1
    if (-not $address) { return $null }
    $wifiText = (netsh wlan show interfaces | Out-String)
    $ssidMatch = [regex]::Match($wifiText, '(?m)^\s*SSID\s*:\s*(.+?)\s*$')
    if (-not $ssidMatch.Success) { return $null }
    $privateText = ((netsh advfirewall monitor show currentprofile | Out-String) -split 'Public Profile:')[0]
    if ($privateText -notmatch [regex]::Escape($ssidMatch.Groups[1].Value.Trim())) { return $null }
    $bytes = $address.Address.GetAddressBytes()
    $mask = [byte[]]::new(4)
    $network = [byte[]]::new(4)
    for ($i = 0; $i -lt 4; $i++) {
        $bits = [Math]::Max(0, [Math]::Min(8, $address.PrefixLength - (8 * $i)))
        $mask[$i] = if ($bits -eq 0) { 0 } else { [byte](256 - [Math]::Pow(2, 8 - $bits)) }
        $network[$i] = $bytes[$i] -band $mask[$i]
    }
    [pscustomobject]@{
        IP = $address.Address.ToString()
        CIDR = "$( [System.Net.IPAddress]::new($network) )/$($address.PrefixLength)"
        Mask = [System.Net.IPAddress]::new($mask).ToString()
        Network = [System.Net.IPAddress]::new($network).ToString()
        Guid = $adapter.Id.ToUpperInvariant().Trim('{}')
    }
}

function Test-HealthFirewall($wifi) {
    $raw = (reg query 'HKLM\SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy\FirewallRules' /v Gentlee-Phase0-Health-LAN 2>$null | Out-String)
    if ($LASTEXITCODE -ne 0) { return $false }
    $expected = @('Action=Allow', 'Active=TRUE', 'Dir=In', 'Protocol=6', 'Profile=Private', 'LPort=8000',
        "RA4=$($wifi.Network)/$($wifi.Mask)", "IF={$($wifi.Guid)}", "App=$basePython")
    foreach ($value in $expected) { if ($raw -notlike "*$value*") { return $false } }
    return $true
}

function Get-PortOwner {
    $line = netstat -ano -p tcp | Where-Object { $_ -match "^\s*TCP\s+\S+:${port}\s+\S+\s+LISTENING\s+(\d+)\s*$" } | Select-Object -First 1
    if ($line -and $line -match 'LISTENING\s+(\d+)') { return [int]$Matches[1] }
    return $null
}

function Test-ExistingGentlee($wifi, [int]$owner) {
    try {
        $process = Get-Process -Id $owner -ErrorAction Stop
        if ($process.Path -ine $basePython) { return $false }
        $health = Invoke-RestMethod -Uri "http://$($wifi.IP):$port/health" -TimeoutSec 3 -ErrorAction Stop
        if ($health.service -ne 'Gentlee-AI' -or $health.status -ne 'online' -or @($health.PSObject.Properties).Count -ne 2) { return $false }
        $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        try { $nonceBytes = [byte[]]::new(24); $random.GetBytes($nonceBytes) } finally { $random.Dispose() }
        $nonce = [Convert]::ToBase64String($nonceBytes)
        $body = @{ nonce = $nonce } | ConvertTo-Json -Compress
        $proof = Invoke-RestMethod -Uri "http://$($wifi.IP):$port/v1/connection/identity" -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 3 -ErrorAction Stop
        if ($proof.protocol -ne 1 -or $proof.host -ne $wifi.IP -or $proof.port -ne $port -or $proof.nonce -ne $nonce) { return $false }
        $local = & $python -m app.services.server_identity
        if ($LASTEXITCODE -ne 0) { return $false }
        $serverId = ($local | Where-Object { $_ -like 'Server ID:*' } | Select-Object -First 1) -replace '^Server ID:\s*', ''
        $fingerprint = (($local | Where-Object { $_ -like 'Public key SHA-256:*' } | Select-Object -First 1) -replace '^Public key SHA-256:\s*', '') -replace '\s', ''
        $sha = [System.Security.Cryptography.SHA256]::Create()
        try { $remoteFingerprint = [BitConverter]::ToString($sha.ComputeHash([Convert]::FromBase64String($proof.public_key))).Replace('-', '') } finally { $sha.Dispose() }
        return $proof.server_id -eq $serverId -and $remoteFingerprint -eq $fingerprint
    } catch { return $false }
}

function Stop-OwnChild {
    if ($script:child -and -not $script:child.HasExited) {
        taskkill /PID $script:child.Id /T /F | Out-Null
        $script:child.WaitForExit(5000) | Out-Null
    }
    $script:child = $null
    $script:boundIp = $null
}

try {
    while ($true) {
        $wifi = Get-TrustedWifi
        if (-not $wifi -or -not (Test-HealthFirewall $wifi)) {
            Stop-OwnChild
            Write-Warning 'No verified Private physical Wi-Fi or matching TCP 8000 firewall scope; backend is stopped.'
            Start-Sleep -Seconds $PollSeconds
            continue
        }
        if ($child -and ($child.HasExited -or $boundIp -ne $wifi.IP)) { Stop-OwnChild }
        if (-not $child) {
            $owner = Get-PortOwner
            if ($owner) {
                if (Test-ExistingGentlee $wifi $owner) {
                    Write-Host "Gentlee backend is already healthy on $($wifi.IP):$port (PID $owner). Keep its existing launcher running; this duplicate launcher will exit."
                    break
                }
                throw "Port $port is owned by PID $owner, which could not be verified as this Gentlee backend. Refusing to stop it."
            }
            $env:GENTLEE_BIND_IP = $wifi.IP
            $env:GENTLEE_PORT = [string]$port
            $child = Start-Process -FilePath $python -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', $wifi.IP, '--port', "$port", '--workers', '1') -WorkingDirectory $backend -PassThru -WindowStyle Hidden
            $boundIp = $wifi.IP
            Write-Host "Started Gentlee backend PID $($child.Id) on $boundIp`:$port; Private Wi-Fi $($wifi.CIDR)."
        }
        Start-Sleep -Seconds $PollSeconds
    }
} finally {
    Stop-OwnChild
    Remove-Item Env:GENTLEE_BIND_IP -ErrorAction SilentlyContinue
}
