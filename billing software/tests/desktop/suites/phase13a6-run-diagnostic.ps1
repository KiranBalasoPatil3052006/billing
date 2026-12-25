$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$exe = Join-Path $projectRoot 'release\win-unpacked\Murali Traders Business Management System.exe'
$run = Join-Path ([System.IO.Path]::GetTempPath()) 'patora-phase13a6-diagnostic-elevated'
$log = Join-Path $run 'process.json'
New-Item -ItemType Directory -Force -Path $run | Out-Null
Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue
$env:ELECTRON_RUN_AS_NODE = $null
$env:PATORA_SMOKE = '1'
$env:PATORA_SMOKE_PHASE = 'phase13a6-diagnostic'
$env:PATORA_USER_DATA = $run
$env:PATORA_ELEVATED = '1'
$started = Get-Date
$process = Start-Process -FilePath $exe -ArgumentList @("--patora-user-data=$run") -PassThru -Wait -WindowStyle Hidden
$ended = Get-Date
[pscustomobject]@{ executable=$exe; started=$started.ToUniversalTime().ToString('o'); ended=$ended.ToUniversalTime().ToString('o'); lifetimeMs=[math]::Round(($ended-$started).TotalMilliseconds); exitCode=$process.ExitCode; stdoutCaptured=$false; stderrCaptured=$false; userData=$run } | ConvertTo-Json | Set-Content -LiteralPath $log -Encoding UTF8
if ($process.ExitCode -ne 0) { exit $process.ExitCode }
