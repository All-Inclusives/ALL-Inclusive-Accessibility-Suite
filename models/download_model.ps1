Param(
    [string]$ModelId = "Xenova/mms-tts-fra",
    [switch]$Force
)

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptRoot

$parts = $ModelId -split '/'
if ($parts.Count -lt 2) {
    Write-Error "ModelId must be of the form 'owner/model' (e.g. Xenova/mms-tts-fra)"
    exit 1
}

$owner = $parts[0]
$name = $parts[1]
$dest = Join-Path $repoRoot "models\$owner\$name"

Write-Host "Repository root: $repoRoot"
Write-Host "Target model path: $dest"

if (Test-Path $dest) {
    if (-not $Force) {
        Write-Host "Destination already exists: $dest"
        Write-Host "Run this script with -Force to remove and re-clone, or remove the folder manually."
        exit 0
    } else {
        Write-Host "Removing existing folder (force)..."
        Remove-Item -Recurse -Force -LiteralPath $dest
    }
}

New-Item -ItemType Directory -Force -Path $dest | Out-Null

function Has-Command($name) {
    return (Get-Command $name -ErrorAction SilentlyContinue) -ne $null
}

if (Has-Command git) {
    try {
        Write-Host "Git detected. Attempting to use Git LFS to clone the model..."
        # Ensure git-lfs is initialized (no-op if already)
        & git lfs install --local 2>$null
        Write-Host "Cloning https://huggingface.co/$ModelId into $dest (this may download large files via LFS)..."
        & git clone "https://huggingface.co/$ModelId" $dest
        if ($LASTEXITCODE -eq 0) {
            Write-Host "Clone completed successfully."
            exit 0
        } else {
            Write-Warning "git clone exited with code $LASTEXITCODE"
        }
    } catch {
        Write-Warning "Git clone failed: $_"
    }
}

if (Has-Command huggingface-cli) {
    try {
        Write-Host "huggingface-cli detected. Attempting to clone via huggingface-cli..."
        & huggingface-cli repo clone $ModelId $dest
        if ($LASTEXITCODE -eq 0) {
            Write-Host "huggingface-cli clone completed successfully."
            exit 0
        } else {
            Write-Warning "huggingface-cli exited with code $LASTEXITCODE"
        }
    } catch {
        Write-Warning "huggingface-cli clone failed: $_"
    }
}

Write-Host "\nAutomatic cloning attempts failed or required tools are missing.\n"
Write-Host "Please install Git LFS (recommended) or the Hugging Face CLI and retry.\n"
Write-Host "Install Git + Git LFS:" 
Write-Host "  1) Install Git: https://git-scm.com/downloads"
Write-Host "  2) Install Git LFS: https://git-lfs.github.com/"
Write-Host "  3) In PowerShell: git lfs install; git clone https://huggingface.co/$ModelId $dest\n"

Write-Host "Or use Hugging Face CLI (requires login & token):"
Write-Host "  pip install huggingface-hub"
Write-Host "  huggingface-cli login"
Write-Host "  huggingface-cli repo clone $ModelId $dest\n"

Write-Host "After the files are placed under models/$owner/$name, reload the extension in chrome://extensions and check the offscreen logs."

exit 1
