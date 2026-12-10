# Construit les paquets Chrome et Firefox dans dist/.
#
#   pwsh -File tools/build.ps1
#   pwsh -File tools/build.ps1 -SkipZip
#
# Aucune dépendance : ni Node, ni npm, ni bundler. Les deux navigateurs
# partagent exactement les mêmes fichiers sources ; seul le manifeste change.

[CmdletBinding()]
param(
    [switch]$SkipZip
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$manifest = Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json
$version = $manifest.version

# Fichiers et dossiers qui ne doivent pas se retrouver dans un paquet.
$excludeDirs = @('.git', 'dist', 'tools', 'captures', 'docs', 'dev-profil', '.github', 'node_modules')
$excludeFiles = @('manifest.firefox.json', 'BUILD.md', 'TESTER.md', 'RELEASE.md', 'Tester.cmd', 'Tester Chrome.cmd', 'Tester Firefox.cmd', '.gitignore', 'Thumbs.db', '.DS_Store')

function Copy-Payload {
    param([string]$Destination)

    New-Item -ItemType Directory -Force -Path $Destination | Out-Null
    Get-ChildItem -Path $root -Force | Where-Object {
        $_.Name -notin $excludeDirs -and
        $excludeFiles -notcontains $_.Name -and
        $_.Extension -notin @('.zip', '.xpi')
    } | ForEach-Object {
        Copy-Item -Path $_.FullName -Destination $Destination -Recurse -Force
    }
}

function New-Zip {
    param([string]$Source, [string]$Archive)

    if (Test-Path $Archive) { Remove-Item $Archive -Force }
    [System.IO.Compression.ZipFile]::CreateFromDirectory(
        $Source,
        $Archive,
        [System.IO.Compression.CompressionLevel]::Optimal,
        $false
    )
}

if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }

$outChrome = Join-Path $dist 'chrome'
$outFirefox = Join-Path $dist 'firefox'

Write-Host 'Copie des sources...'
Copy-Payload $outChrome
Copy-Payload $outFirefox

# Firefox : même code, manifeste different.
Copy-Item (Join-Path $root 'manifest.firefox.json') (Join-Path $outFirefox 'manifest.json') -Force

# Garde-fous : le manifeste Firefox doit rester valide et coherent avec Chrome.
$ff = Get-Content (Join-Path $outFirefox 'manifest.json') -Raw | ConvertFrom-Json
if ($ff.manifest_version -ne 3) { throw 'manifest.firefox.json : manifest_version doit valoir 3.' }
if (-not $ff.browser_specific_settings.gecko.id) { throw 'manifest.firefox.json : browser_specific_settings.gecko.id manquant.' }
if (-not $ff.browser_specific_settings.gecko.data_collection_permissions) { throw 'manifest.firefox.json : data_collection_permissions manquant (obligatoire pour AMO).' }
if ($ff.background.service_worker) { throw 'manifest.firefox.json : service_worker n''existe pas dans Firefox, utiliser background.scripts.' }
if (-not $ff.background.scripts) { throw 'manifest.firefox.json : background.scripts manquant.' }
if ($ff.version -ne $version) { throw "Version desynchronisee : Chrome $version, Firefox $($ff.version)." }

if (-not $SkipZip) {
    Write-Host 'Compression...'
    New-Zip $outChrome (Join-Path $dist "rgaa4all-chrome-$version.zip")
    New-Zip $outFirefox (Join-Path $dist "rgaa4all-firefox-$version.zip")
}

Write-Host ''
Write-Host "Paquets prets dans $dist :"
Get-ChildItem $dist | ForEach-Object {
    if ($_.PSIsContainer) { Write-Host ("  {0}/" -f $_.Name) }
    else { Write-Host ("  {0}  ({1:N0} Ko)" -f $_.Name, ($_.Length / 1KB)) }
}
