param(
  [switch]$SkipDesktop,
  [switch]$SkipCloud,
  [switch]$Verify
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

function Assert-Command {
  param([string]$Name, [string]$Hint)
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Missing required tool '$Name'. $Hint"
  }
}

function Install-ProjectDependencies {
  param([string]$Dir, [string]$Label)
  if (-not (Test-Path $Dir)) {
    Write-Warning "Skipping $Label (folder not found: $Dir)"
    return
  }
  Write-Host "`n=== Installing dependencies: $Label ===" -ForegroundColor Cyan
  Push-Location $Dir
  try {
    if (Test-Path 'package-lock.json') {
      npm ci
      if ($LASTEXITCODE -ne 0) {
        Write-Warning "npm ci failed in $Label; retrying with npm install..."
        npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed in $Label." }
      }
    } else {
      npm install
      if ($LASTEXITCODE -ne 0) { throw "npm install failed in $Label." }
    }
  } finally {
    Pop-Location
  }
}

Write-Host "=== Murali Traders Monorepo Setup ===" -ForegroundColor Green
Assert-Command -Name 'node' -Hint 'Install Node.js 22 LTS+ from https://nodejs.org/'
Assert-Command -Name 'npm' -Hint 'Install Node.js 22 LTS+ (includes npm) from https://nodejs.org/'

$nodeVersion = node -v
Write-Host "Node version: $nodeVersion"
Write-Host "npm version:  $(npm -v)"
$nodeMajor = [int](($nodeVersion.TrimStart('v') -split '\.')[0])
if ($nodeMajor -lt 20) {
  Write-Warning "Node.js 22+ is recommended (detected $nodeVersion)."
}

if (Get-Command 'git' -ErrorAction SilentlyContinue) {
  if (Test-Path (Join-Path $RepoRoot '.git')) {
    git -C $RepoRoot lfs version *> $null
    if ($LASTEXITCODE -eq 0) {
      Write-Host "`n=== Pulling Git LFS binary assets ===" -ForegroundColor Cyan
      git -C $RepoRoot lfs pull
      if ($LASTEXITCODE -ne 0) {
        Write-Warning 'git lfs pull returned a non-zero exit code. Check your Git LFS setup if binary assets look missing.'
      }
    } else {
      Write-Warning 'Git LFS is not installed. Run "git lfs install && git lfs pull" to download binary assets (.ico, .png, .xlsx).'
    }
  }
}

$DesktopDir = Join-Path $RepoRoot 'billing software'
$CloudDir = Join-Path $RepoRoot 'murali-traders-cloud'

if (-not $SkipDesktop) {
  Install-ProjectDependencies -Dir $DesktopDir -Label 'billing software (Desktop App)'
}

if (-not $SkipCloud) {
  Install-ProjectDependencies -Dir $CloudDir -Label 'murali-traders-cloud (Cloud Licensing)'
  $EnvExample = Join-Path $CloudDir '.env.example'
  $EnvLocal = Join-Path $CloudDir '.env.local'
  if ((Test-Path $EnvExample) -and -not (Test-Path $EnvLocal)) {
    Copy-Item -LiteralPath $EnvExample -Destination $EnvLocal
    Write-Host "`nCreated murali-traders-cloud\.env.local from .env.example." -ForegroundColor Yellow
    Write-Host "Edit it with your DATABASE_URL, ADMIN_INITIAL_*, and AUTH_SECRET before running cloud scripts." -ForegroundColor Yellow
  } elseif (Test-Path $EnvLocal) {
    Write-Host "`nmurali-traders-cloud\.env.local already exists (left unchanged)."
  }
}

if ($Verify) {
  if (-not $SkipDesktop -and (Test-Path $DesktopDir)) {
    Write-Host "`n=== Verifying billing software ===" -ForegroundColor Cyan
    Push-Location $DesktopDir
    try {
      npm run typecheck; if ($LASTEXITCODE -ne 0) { throw 'Desktop typecheck failed.' }
      npm test;          if ($LASTEXITCODE -ne 0) { throw 'Desktop unit tests failed.' }
      npm run build;     if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed.' }
    } finally {
      Pop-Location
    }
  }
  if (-not $SkipCloud -and (Test-Path $CloudDir)) {
    Write-Host "`n=== Verifying murali-traders-cloud ===" -ForegroundColor Cyan
    Push-Location $CloudDir
    try {
      npm run typecheck; if ($LASTEXITCODE -ne 0) { throw 'Cloud typecheck failed.' }
    } finally {
      Pop-Location
    }
  }
}

Write-Host "`n=== Setup Complete ===" -ForegroundColor Green
Write-Host "Desktop app (run in 2 terminals):"
Write-Host '  Terminal 1: cd "billing software"; npm run dev'
Write-Host '  Terminal 2: cd "billing software"; npm run desktop:dev'
Write-Host "Cloud dashboard:"
Write-Host '  1. Update murali-traders-cloud\.env.local'
Write-Host '  2. cd "murali-traders-cloud"; npm run db:push; npm run init-admin; npm run dev'
Write-Host "Full guide: SETUP.md"
