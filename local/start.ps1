# Start the JAK Consult CPD Academy on this computer (Windows).
# Needs Docker Desktop running. First start takes 10-20 minutes.
# Run from PowerShell:  powershell -ExecutionPolicy Bypass -File local\start.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

docker info *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Docker isn't running. Start Docker Desktop, wait until it says it's running, then try again."
  exit 1
}

function New-Secret([int]$bytes = 32) {
  $b = New-Object byte[] $bytes
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return $b
}
function New-Base64 { [Convert]::ToBase64String((New-Secret 32)) }
function New-Hex([int]$bytes) { -join ((New-Secret $bytes) | ForEach-Object { $_.ToString("x2") }) }

if (-not (Test-Path .env)) {
  $adminPw = "Jak-" + (New-Hex 6)
  $dbPw = New-Hex 16
  $text = Get-Content env.template -Raw
  $text = $text.Replace("__ADMIN_PASSWORD__", $adminPw).Replace("__DB_PASSWORD__", $dbPw)
  $text = $text.Replace("__SECRET_1__", (New-Base64)).Replace("__SECRET_2__", (New-Base64)).Replace("__SECRET_3__", (New-Base64))
  [System.IO.File]::WriteAllText((Join-Path $PSScriptRoot ".env"), $text.Replace("`r`n", "`n"))
  Write-Host "Created local\.env with a new admin password."
}

Write-Host "Building and starting (the first time downloads and builds a lot; please wait)..."
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Waiting for the academy to come up..."
$status = "starting"
for ($i = 0; $i -lt 120; $i++) {
  $id = docker compose ps -q app
  $status = docker inspect -f "{{.State.Health.Status}}" $id 2>$null
  if ($status -eq "healthy") { break }
  Start-Sleep -Seconds 5
}
if ($status -ne "healthy") {
  Write-Host "The academy didn't start in time. See the logs with: docker compose logs app"
  exit 1
}

if (-not (Test-Path .branded)) {
  Write-Host "Applying JAK Consult branding and signup fields..."
  docker compose exec -T app sh -c 'cd /app/api && uv run --no-sync python scripts/jak_cpd_setup.py --api http://localhost --email "$LEARNHOUSE_INITIAL_ADMIN_EMAIL" --password "$LEARNHOUSE_INITIAL_ADMIN_PASSWORD"'
  if ($LASTEXITCODE -eq 0) { New-Item .branded -ItemType File | Out-Null }
}

$envText = Get-Content .env
$email = ($envText | Where-Object { $_ -like "LEARNHOUSE_INITIAL_ADMIN_EMAIL=*" }) -replace "^[^=]*=", ""
$pw = ($envText | Where-Object { $_ -like "LEARNHOUSE_INITIAL_ADMIN_PASSWORD=*" }) -replace "^[^=]*=", ""
Write-Host ""
Write-Host "The academy is running: open http://localhost"
Write-Host "Admin sign-in: $email / $pw"
Write-Host "Stop it with: docker compose -f local\docker-compose.yml down"
