# Upload the Windows build to Steam with SteamPipe.
#
#   .\upload.ps1 -AppId 1234560 -DepotId 1234561 -SteamUser yourlogin [-SteamCmd C:\steamcmd\steamcmd.exe] [-Build]
#
# -Build runs `npm run build` in ..\desktop first. SteamCMD asks for your password and Steam Guard code itself:
# nothing is stored here. The upload lands on Steamworks as a new build; set it live on a branch there
# (App Admin > SteamPipe > Builds). Get SteamCMD from Valve: https://developer.valvesoftware.com/wiki/SteamCMD
param(
  [Parameter(Mandatory = $true)][string]$AppId,
  [Parameter(Mandatory = $true)][string]$DepotId,
  [Parameter(Mandatory = $true)][string]$SteamUser,
  [string]$SteamCmd = 'C:\steamcmd\steamcmd.exe',
  [switch]$Build
)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktop = Join-Path $here '..\desktop'
$content = Join-Path $desktop 'dist\win-unpacked'

if ($Build) {
  Push-Location $desktop
  try { npm run build } finally { Pop-Location }
}
if (-not (Test-Path (Join-Path $content 'Grey Zone.exe'))) {
  throw "No build at $content. Run with -Build, or run 'npm run build' in desktop\ first."
}
if (-not (Test-Path $SteamCmd)) { throw "SteamCMD not found at $SteamCmd. Pass -SteamCmd with its path." }

# fill the App ID and depot ID into copies of the build scripts
$out = Join-Path $here 'build'
New-Item -ItemType Directory -Force $out | Out-Null
(Get-Content (Join-Path $here 'app_build.vdf') -Raw).Replace('APP_ID', $AppId).Replace('DEPOT_ID', $DepotId).
  Replace('..\desktop\dist\win-unpacked\', ((Resolve-Path $content).Path + '\')).
  Replace('.\output\', ((Join-Path $here 'output') + '\')) |
  Set-Content -Encoding utf8 (Join-Path $out 'app_build.vdf')
(Get-Content (Join-Path $here 'depot_build.vdf') -Raw).Replace('DEPOT_ID', $DepotId) |
  Set-Content -Encoding utf8 (Join-Path $out 'depot_build.vdf')

& $SteamCmd +login $SteamUser +run_app_build (Join-Path $out 'app_build.vdf') +quit
if ($LASTEXITCODE -ne 0) { throw "SteamCMD failed with exit code $LASTEXITCODE" }
Write-Host 'Uploaded. Set the build live on a branch in Steamworks: App Admin > SteamPipe > Builds.'
