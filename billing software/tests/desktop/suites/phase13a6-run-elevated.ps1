$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$exe = Join-Path $projectRoot 'release\win-unpacked\Murali Traders Business Management System.exe'
$run = Join-Path ([System.IO.Path]::GetTempPath()) 'patora-phase13a6-lifecycle-elevated'
$out = Join-Path $run 'lifecycle.out.log'
New-Item -ItemType Directory -Force -Path $run | Out-Null
$env:ELECTRON_RUN_AS_NODE = $null
$env:PATORA_SMOKE = '1'
$env:PATORA_SMOKE_PHASE = 'phase13a6-lifecycle'
$env:PATORA_USER_DATA = $run
$env:PATORA_ELEVATED = '1'
& $exe "--patora-user-data=$run" *> $out
exit $LASTEXITCODE
