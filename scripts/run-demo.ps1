[CmdletBinding()]
param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 8501,
    [ValidateSet('supabase', 'postgres', 'memory')]
    [string]$Source = 'supabase',
    [string]$BolsasCsv
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'uv-env.ps1')

if (-not (Test-Path -LiteralPath $VracPython -PathType Leaf)) {
    throw 'Ambiente ausente. Execute .\scripts\bootstrap.ps1 primeiro.'
}

$previousBolsasCsv = $env:VRAC_BOLSAS_CSV
if ($BolsasCsv) {
    if ($Source -ne 'supabase' -or -not (Test-Path -LiteralPath $BolsasCsv -PathType Leaf) -or
        [IO.Path]::GetExtension($BolsasCsv) -ne '.csv') {
        throw 'Bolsas exige um arquivo CSV local e a origem supabase.'
    }
    $env:VRAC_BOLSAS_CSV = (Resolve-Path -LiteralPath $BolsasCsv).ProviderPath
}

# Inicia localmente. A origem institucional exige conta autorizada.
$env:VRAC_ENVIRONMENT = 'development'
$env:VRAC_DATA_MODE = 'synthetic'
$env:VRAC_DEMO_SOURCE = $Source
Write-Host 'POC LOCAL: Supabase exige acesso autorizado.'
Push-Location $VracProjectRoot
try {
    & $VracPython -m streamlit run app.py --server.address 127.0.0.1 --server.port $Port --server.headless true --server.fileWatcherType none --browser.gatherUsageStats false
    if ($LASTEXITCODE -ne 0) { throw 'A demonstracao encerrou com erro.' }
}
finally {
    Pop-Location
    $env:VRAC_BOLSAS_CSV = $previousBolsasCsv
}
