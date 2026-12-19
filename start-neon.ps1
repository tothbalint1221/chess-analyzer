$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'backend'
$python = Join-Path $backend '.venv\Scripts\python.exe'
$config = Join-Path $PSScriptRoot '.env'

if (!(Test-Path -LiteralPath $python)) { throw 'Set up backend/.venv first. See README.md.' }
if (!(Test-Path -LiteralPath $config)) { throw 'Create .env in the project root first.' }

# Read only the connection setting. Never execute the contents of .env.
$entries = @(Get-Content -LiteralPath $config -Encoding UTF8 | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' })
if ($entries.Count -ne 1) { throw 'Expected exactly one DATABASE_URL in .env.' }
$url = ($entries[0] -split '=', 2)[1].Trim().Trim('"', "'")
$uri = $url -as [Uri]
if (!$uri.IsAbsoluteUri -or $uri.Scheme -notin 'postgresql','postgres' -or
    $uri.Host -notlike '*.neon.tech' -or $uri.Query -notmatch '[?&]sslmode=(require|verify-ca|verify-full)(&|$)') {
    throw 'Expected a Neon PostgreSQL URL with SSL enabled. Check .env.'
}

$previous = $env:DATABASE_URL
Push-Location -LiteralPath $backend
try {
    $env:DATABASE_URL = $url
    & $python -m uvicorn chess_analyzer.api.app:app --host 127.0.0.1 --port 8000
    if ($LASTEXITCODE -ne 0) { throw 'Neon backend stopped with an error.' }
} finally {
    $env:DATABASE_URL = $previous
    Pop-Location
}
