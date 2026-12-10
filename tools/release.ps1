# Prépare une version : met à jour les deux manifestes, reconstruit, vérifie.
#
#   pwsh -File tools/release.ps1 -Version 3.1
#
# Le numéro doit être identique dans manifest.json (Chrome) et manifest.firefox.json
# (Firefox) : c'est ce qui garantit qu'une même version part sur les deux boutiques.

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^\d+\.\d+(\.\d+)?$')]
    [string]$Version,

    [switch]$SansLint
)

$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent $PSScriptRoot
$manifestes = @('manifest.json', 'manifest.firefox.json')

foreach ($nom in $manifestes) {
    $chemin = Join-Path $racine $nom
    $contenu = Get-Content $chemin -Raw
    $avant = ([regex]::Match($contenu, '"version"\s*:\s*"([^"]+)"')).Groups[1].Value
    $contenu = [regex]::Replace($contenu, '"version"\s*:\s*"[^"]+"', '"version": "' + $Version + '"', 1)
    Set-Content -Path $chemin -Value $contenu -NoNewline -Encoding UTF8
    Write-Host ("{0,-24} {1} -> {2}" -f $nom, $avant, $Version)
}

Write-Host ''
Write-Host 'Construction...'
& pwsh -NoProfile -File (Join-Path $PSScriptRoot 'build.ps1')

if (-not $SansLint) {
    Write-Host ''
    Write-Host 'Validation du manifeste Firefox...'
    try {
        & npx --yes web-ext lint --source-dir (Join-Path $racine 'dist\firefox') --output text
    } catch {
        Write-Warning "Lint non exécuté (npx indisponible ?) : $_"
    }
}

Write-Host ''
Write-Host 'À FAIRE MAINTENANT :'
Write-Host ("  Chrome  : deposer dist\rgaa4all-chrome-{0}.zip sur le Chrome Web Store" -f $Version)
Write-Host ("  Firefox : deposer dist\rgaa4all-firefox-{0}.zip sur addons.mozilla.org" -f $Version)
Write-Host '  Page    : mettre a jour les badges de version dans docs\index.html'
Write-Host '  Commit  : git add -A ; git commit -m "Version ' + $Version + '" ; git push'
Write-Host ''
Write-Host 'Detail de la procedure : RELEASE.md'
