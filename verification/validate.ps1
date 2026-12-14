# Builds the EARS translator and the Z3 validator, validates the tickets in specs/, and writes every rule to rules.json.
# Usage:  .\validate.ps1                  (drafts included, so the result is provisional)
#         .\validate.ps1 -ApprovedOnly    (only records a person has approved)
#         .\validate.ps1 -LintOnly        (sentence shapes only; needs no solver)
param([switch]$ApprovedOnly, [switch]$LintOnly)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
# The EARS tools are a separate project with its own repository. It is looked for in the folder named by the
# environment variable EARS_HOME, then in a folder named ears beside this repository, then in C:\DEV\ears.
$candidates = @($env:EARS_HOME, (Join-Path $root '..\..\ears'), 'C:\DEV\ears') | Where-Object { $_ }
$earsRoot = $candidates | Where-Object { Test-Path "$_\EarsTranslator.slnx" } | Select-Object -First 1
if (-not $earsRoot) { throw "The EARS tools were not found in: $($candidates -join ', '). Check them out, or set EARS_HOME to where they are." }
dotnet build "$earsRoot\src\EarsTranslator\EarsTranslator.csproj" -c Release -nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'build of the EARS translator failed' }
$earsFw = ([xml](Get-Content "$earsRoot\Directory.Build.props")).Project.PropertyGroup.EarsFramework
$ears = "$earsRoot\src\EarsTranslator\bin\Release\$earsFw\EarsTranslator.dll"
if ($LintOnly) {
  dotnet $ears lint --specs "$root\..\specs"
  exit $LASTEXITCODE
}
dotnet build "$earsRoot\src\EarsValidator\EarsValidator.csproj" -c Release -nologo -v q | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'build of the validator failed' }
$validator = "$earsRoot\src\EarsValidator\bin\Release\$earsFw\EarsValidator.dll"
$extra = @()
if ($ApprovedOnly) { $extra = @('--approved-only', 'true') }
dotnet $validator analyse --ears $ears --specs "$root\..\specs" --spec "$root\spec" --out "$root\out" @extra
$result = $LASTEXITCODE
# every rule in one file, rules.json, rebuilt from what the tools just wrote (it records whether this run passed)
if (Test-Path "$root\out\translation.json") {
  $ErrorActionPreference = 'Continue'
  node "$root\export-rules.mjs"
  if ($LASTEXITCODE -ne 0) { Write-Host 'writing rules.json failed'; if ($result -eq 0) { $result = 1 } }
}
exit $result
