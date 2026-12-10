# Signe et dépose la version Firefox sur addons.mozilla.org.
#
#   pwsh -File tools/signer-firefox.ps1
#
# Les clés se créent sur https://addons.mozilla.org/developers/addon/api/key/
# (JWT issuer = clé, JWT secret = secret). Elles ne sont demandées qu'une fois,
# en saisie masquée : elles ne passent ni par un fichier ni par un historique.
#
# Le canal « unlisted » correspond à l'auto-distribution déjà utilisée pour 3.0 :
# Mozilla signe le paquet, la mise à jour se propage ensuite par son service.

[CmdletBinding()]
param(
    [string]$Cle,
    [string]$Secret
)

$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent $PSScriptRoot
$source = Join-Path $racine 'dist\firefox'
$sortie = Join-Path $racine 'dist\signe'

if (-not (Test-Path (Join-Path $source 'manifest.json'))) {
    throw "Paquet Firefox introuvable : $source. Lancez d'abord tools/build.ps1"
}

$version = (Get-Content (Join-Path $source 'manifest.json') -Raw | ConvertFrom-Json).version
Write-Host "Version à signer : $version"

if (-not $Cle)    { $Cle = Read-Host 'Cle API AMO (JWT issuer)' }
if (-not $Secret) {
    $secure = Read-Host 'Secret API AMO (JWT secret)' -AsSecureString
    $Secret = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}

New-Item -ItemType Directory -Force -Path $sortie | Out-Null

Write-Host 'Envoi à addons.mozilla.org...'
& npx --yes web-ext sign `
    --api-key $Cle `
    --api-secret $Secret `
    --source-dir $source `
    --channel unlisted `
    --artifacts-dir $sortie

if ($LASTEXITCODE -ne 0) {
    throw "La signature a échoué (code $LASTEXITCODE). Vérifiez les clés et que la version $version n'est pas déjà déposée."
}

Write-Host ''
Write-Host "Paquet signé dans : $sortie"
Get-ChildItem $sortie -Filter '*.xpi' | ForEach-Object {
    Write-Host ("  {0}  ({1:N0} Ko)" -f $_.Name, ($_.Length / 1KB))
}
Write-Host ''
Write-Host 'La mise à jour est publiée : Firefox la proposera aux utilisateurs installés.'
