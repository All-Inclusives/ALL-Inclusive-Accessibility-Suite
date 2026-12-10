# Prépare et ouvre l'extension en local pour les tests manuels.
#
#   pwsh -File tools/dev/tester.ps1                 # Chrome + Firefox
#   pwsh -File tools/dev/tester.ps1 -Navigateur chrome
#   pwsh -File tools/dev/tester.ps1 -SansBuild

[CmdletBinding()]
param(
    [ValidateSet('chrome', 'firefox', 'les-deux')]
    [string]$Navigateur = 'les-deux',
    [switch]$SansBuild
)

$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$chrome = Join-Path $racine 'dist\chrome'
$firefox = Join-Path $racine 'dist\firefox'

if (-not $SansBuild) {
    Write-Host 'Construction des paquets...'
    $shell = if (Get-Command pwsh -ErrorAction SilentlyContinue) { 'pwsh' } else { 'powershell.exe' }
    & $shell -NoProfile -File (Join-Path $racine 'tools\build.ps1') | Out-Null
}

if (-not (Test-Path (Join-Path $chrome 'manifest.json'))) {
    throw "Paquet Chrome introuvable : $chrome"
}

function Ouvrir-Navigateur {
    param([string]$Nom, [string]$Chemin, [string]$Page, [string]$Dossier)

    if (-not (Test-Path $Chemin)) {
        Write-Warning "$Nom introuvable : $Chemin"
        return
    }
    Start-Process -FilePath $Chemin -ArgumentList $Page
    Start-Process -FilePath 'explorer.exe' -ArgumentList $Dossier
}

if ($Navigateur -in @('chrome', 'les-deux')) {
    Ouvrir-Navigateur -Nom 'Chrome' `
        -Chemin 'C:\Program Files\Google\Chrome\Application\chrome.exe' `
        -Page 'chrome://extensions' -Dossier $chrome
}

if ($Navigateur -in @('firefox', 'les-deux')) {
    Ouvrir-Navigateur -Nom 'Firefox' `
        -Chemin 'C:\Program Files\Mozilla Firefox\firefox.exe' `
        -Page 'about:debugging#/runtime/this-firefox' -Dossier $firefox
}

Write-Host ''
Write-Host 'Dans Chrome   : Mode développeur -> Charger l''extension non empaquetée -> dist\chrome'
Write-Host 'Dans Firefox  : Charger un module complémentaire temporaire -> dist\firefox\manifest.json'
Write-Host 'Détail des étapes : TESTER.md'
