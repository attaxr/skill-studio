# Builds and starts Skill Studio and a self-hosted Convex backend with docker compose.
# Usage: .\scripts\deploy.ps1   (run again to redeploy; data stays in the "data" volume)
$ErrorActionPreference = 'Stop'

Set-Location (Join-Path $PSScriptRoot '..')
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker is not installed.' }

# Docker writes progress to stderr. Windows PowerShell 5.1 would treat that as an error, so check the exit code only.
function Invoke-Docker {
  $ErrorActionPreference = 'Continue'
  & docker @args
  if ($LASTEXITCODE -ne 0) { throw "docker $($args -join ' ') failed with exit code $LASTEXITCODE." }
}

if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
  Write-Host 'Created .env from .env.example.'
}
$envText = [IO.File]::ReadAllText((Resolve-Path .env))
if ($envText -notmatch '(?m)^INSTANCE_SECRET=\S') {
  $bytes = [byte[]]::new(32)
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secret = -join ($bytes | ForEach-Object { $_.ToString('x2') })
  $envText = $envText -replace '(?m)^INSTANCE_SECRET=.*$', "INSTANCE_SECRET=$secret"
  # Write without a BOM and keep LF endings so docker compose reads it cleanly.
  [IO.File]::WriteAllText((Resolve-Path .env), $envText, [Text.UTF8Encoding]::new($false))
  Write-Host 'Generated INSTANCE_SECRET in .env. Keep it: the admin key depends on it.'
}

Write-Host 'Starting the Convex backend...'
Invoke-Docker compose up -d --wait backend

$adminKey = (Invoke-Docker compose exec -T backend ./generate_admin_key.sh 2>$null | Where-Object { $_.Trim() } | Select-Object -Last 1).Trim()
if (-not $adminKey) { throw 'Could not generate a Convex admin key.' }

Write-Host 'Pushing the Convex functions...'
$env:CONVEX_SELF_HOSTED_ADMIN_KEY = $adminKey
try {
  Invoke-Docker compose --profile deploy run --rm --build convex-deploy
} finally {
  Remove-Item Env:CONVEX_SELF_HOSTED_ADMIN_KEY
}

Write-Host 'Building and starting the app...'
Invoke-Docker compose up -d --build --wait web dashboard

$vars = @{}
foreach ($line in [IO.File]::ReadAllLines((Resolve-Path .env))) {
  if ($line -match '^([A-Z_]+)=(.*)$') { $vars[$Matches[1]] = $Matches[2] }
}
$webPort = if ($vars.WEB_PORT) { $vars.WEB_PORT } else { '3000' }
$dashboardPort = if ($vars.DASHBOARD_PORT) { $vars.DASHBOARD_PORT } else { '6791' }
Write-Host ''
Write-Host 'Skill Studio is running.'
Write-Host "  App:        http://localhost:$webPort"
Write-Host "  Dashboard:  http://localhost:$dashboardPort"
Write-Host "  Admin key:  $adminKey   (sign in to the dashboard with it)"
