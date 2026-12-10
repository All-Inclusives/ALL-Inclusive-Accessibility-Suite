# Republie la page publique sur la branche gh-pages, à partir de docs/ sur main.
#
#   pwsh -File tools/publier-page.ps1
#
# Utile tant que GitHub Pages est configuré sur la branche gh-pages. Si vous basculez
# la source sur « main / docs » (Settings > Pages), ce script devient inutile : chaque
# commit sur docs/ publie automatiquement.

[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent $PSScriptRoot
$page = 'https://all-inclusives.github.io/ALL-Inclusive-Accessibility-Suite/'

Write-Host 'Récupération de main...'
& git -C $racine fetch origin main --quiet
if ($LASTEXITCODE -ne 0) { throw 'git fetch a échoué' }

$tree = (& git -C $racine rev-parse origin/main:docs).Trim()
if ($tree.Length -ne 40) { throw "Dossier docs introuvable sur origin/main : $tree" }

$message = 'Page publique — instantané du ' + (Get-Date -Format 'yyyy-MM-dd HH:mm')
$commit = (& git -C $racine commit-tree $tree -m $message).Trim()
if ($commit.Length -ne 40) { throw "commit-tree a échoué : $commit" }

Write-Host 'Publication...'
& git -C $racine push origin "${commit}:refs/heads/gh-pages" --force
if ($LASTEXITCODE -ne 0) { throw 'git push a échoué' }

Write-Host ''
Write-Host "Page publiée : $page"
Write-Host 'Le déploiement prend une à deux minutes.'
