$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $backend
& '.\.venv\Scripts\python.exe' -m app.services.server_identity
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
