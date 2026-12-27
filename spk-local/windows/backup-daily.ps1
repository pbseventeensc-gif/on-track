# Wellen Production - Backup Harian Aman (Hot SQLite VACUUM INTO + ocr-uploads)
[CmdletBinding()]
param(
    [string]$DataDir = "",
    [int]$KeepDays = 14
)

$ErrorActionPreference = "Stop"
if (-not $DataDir) {
    $RootDir = Resolve-Path (Join-Path $PSScriptRoot "..\..")
    $DataDir = Join-Path $RootDir "data"
}

$DbFile = Join-Path $DataDir "workspace.sqlite"
if (-not (Test-Path -LiteralPath $DbFile)) {
    Write-Host "[SKIP] Database belum ada: $DbFile"
    exit 0
}

$Stamp = Get-Date -Format "yyyy-MM-dd"
$BackupRoot = Join-Path $DataDir "backups"
$TargetDir = Join-Path $BackupRoot $Stamp
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

$OutDb = Join-Path $TargetDir "workspace.sqlite"
if (Test-Path -LiteralPath $OutDb) {
    Remove-Item -LiteralPath $OutDb -Force
}

$JsScript = @"
const { DatabaseSync } = require('node:sqlite');
const src = process.env.SRC_DB;
const dst = process.env.DST_DB.replace(/\\/g, '/').replace(/'/g, "''");
const db = new DatabaseSync(src, { readOnly: true });
db.exec("VACUUM INTO '" + dst + "'");
db.close();
console.log('Backup SQLite OK:', process.env.DST_DB);
"@

$env:SRC_DB = $DbFile
$env:DST_DB = $OutDb
node -e $JsScript

$UploadsSrc = Join-Path $DataDir "ocr-uploads"
if (Test-Path -LiteralPath $UploadsSrc) {
    $UploadsDst = Join-Path $TargetDir "ocr-uploads"
    Copy-Item -LiteralPath $UploadsSrc -Destination $UploadsDst -Recurse -Force
    Write-Host "Backup ocr-uploads OK: $UploadsDst"
}

# Copy config auth & agent key so recovery is complete
foreach ($meta in @("auth-users.json", "agent-key.txt")) {
    $p = Join-Path $DataDir $meta
    if (Test-Path -LiteralPath $p) {
        Copy-Item -LiteralPath $p -Destination (Join-Path $TargetDir $meta) -Force
    }
}

# Hapus backup lebih lama dari $KeepDays hari
$Cutoff = (Get-Date).AddDays(-$KeepDays)
Get-ChildItem -LiteralPath $BackupRoot -Directory | Where-Object { $_.LastWriteTime -lt $Cutoff } | ForEach-Object {
    Remove-Item -LiteralPath $_.FullName -Recurse -Force
    Write-Host "Hapus backup lama: $($_.Name)"
}
