$ErrorActionPreference = 'Stop'
if ((hostname).Trim().ToUpperInvariant() -ne 'SARAN') { throw 'Run this script on Victus only.' }
if ((whoami).Trim().ToLowerInvariant() -ne 'saran\gentlee_share') { throw 'Run as the existing gentlee_share account.' }

$root = Split-Path -Parent $PSScriptRoot
$executable = Join-Path $root 'runtime\ollama\ollama.exe'
$store = Join-Path $root 'models\ollama-store'
if (-not (Test-Path -LiteralPath $executable)) { throw "Ollama CLI missing: $executable" }
if (-not (Test-Path -LiteralPath $store)) { New-Item -ItemType Directory -Path $store | Out-Null }

$owner = netstat -ano -p tcp | Where-Object { $_ -match '^\s*TCP\s+\S+:11434\s+\S+\s+LISTENING\s+(\d+)\s*$' } | Select-Object -First 1
if ($owner) {
    $pidText = [regex]::Match($owner, 'LISTENING\s+(\d+)').Groups[1].Value
    $process = Get-Process -Id ([int]$pidText) -ErrorAction SilentlyContinue
    if ($process -and $process.Path -ieq $executable -and $owner -match '127\.0\.0\.1:11434') {
        try {
            $version = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/version' -TimeoutSec 3
            if ($version.version) {
                Write-Host "The local Ollama server is already healthy on 127.0.0.1:11434 (PID $pidText). Keep its original terminal open."
                exit 0
            }
        } catch {}
    }
    throw "Port 11434 is occupied by PID $pidText; refusing to stop or replace it."
}

$env:OLLAMA_HOST = '127.0.0.1:11434'
$env:OLLAMA_MODELS = $store
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_CONTEXT_LENGTH = '2048'
Write-Host "Starting Victus-local Ollama with store $store. Press Ctrl+C in this terminal to stop."
& $executable serve
