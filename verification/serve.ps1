# Starts the EARS page on this repository's tickets: http://127.0.0.1:5174/
# The page shows each translation and each validation stage, and its Review tab is where a person approves records.
param([int]$Port = 5174)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$candidates = @($env:EARS_HOME, (Join-Path $root '..\..\ears'), 'C:\DEV\ears') | Where-Object { $_ }
$earsRoot = $candidates | Where-Object { Test-Path "$_\EarsTranslator.slnx" } | Select-Object -First 1
if (-not $earsRoot) { throw "The EARS tools were not found in: $($candidates -join ', '). Check them out, or set EARS_HOME to where they are." }
dotnet build "$earsRoot\EarsTranslator.slnx" -c Release -nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'build of the EARS tools failed' }
$earsFw = ([xml](Get-Content "$earsRoot\Directory.Build.props")).Project.PropertyGroup.EarsFramework
Push-Location $earsRoot
try {
  dotnet "src\EarsWeb\bin\Release\$earsFw\EarsWeb.dll" --specs "$root\..\specs" --spec "$root\spec" --out "$root\out" --port $Port
}
finally { Pop-Location }
