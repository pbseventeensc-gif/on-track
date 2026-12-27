# Wellen Production - Updater 1-Klik Aman
# Memperbarui file aplikasi dari ZIP terbaru di folder Downloads (atau URL di data\update-url.txt)
# TANPA menimpa data\, database SQLite, akun user, agent-key.txt, atau spk-local\agent\config.json.
[CmdletBinding()]
param([string]$ZipPath = "")

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$DataDir = Join-Path $RootDir "data"
$UpdateUrlFile = Join-Path $DataDir "update-url.txt"
$TempDir = Join-Path $env:TEMP ("wellen-update-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))

try {
    Write-Host "==============================================" -ForegroundColor Cyan
    Write-Host "   Wellen Production - Update Aplikasi Aman   " -ForegroundColor Cyan
    Write-Host "==============================================" -ForegroundColor Cyan
    Write-Host "Folder aplikasi : $RootDir"
    Write-Host ""

    if (-not $ZipPath -and (Test-Path -LiteralPath $UpdateUrlFile)) {
        $url = (Get-Content -LiteralPath $UpdateUrlFile -Raw -Encoding UTF8).Trim()
        if ($url -match '^https://') {
            New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
            $dlPath = Join-Path $TempDir "wellen-produksi-windows.zip"
            Write-Host "Mengunduh update dari URL..." -ForegroundColor Yellow
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            Invoke-WebRequest -Uri $url -OutFile $dlPath -UseBasicParsing
            $ZipPath = $dlPath
        }
    }

    if (-not $ZipPath) {
        $downloads = Join-Path $env:USERPROFILE "Downloads"
        $candidate = Get-ChildItem -LiteralPath $downloads -Filter "wellen-produksi-windows*.zip" -File -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending |
            Select-Object -First 1
        if ($candidate) {
            $ZipPath = $candidate.FullName
        }
    }

    if (-not $ZipPath -or -not (Test-Path -LiteralPath $ZipPath)) {
        Write-Host "[ERROR] File wellen-produksi-windows.zip tidak ditemukan di folder Downloads." -ForegroundColor Red
        Write-Host "Download ZIP terbaru terlebih dahulu, lalu jalankan UPDATE-APLIKASI.bat lagi." -ForegroundColor Yellow
        exit 1
    }

    Write-Host "Memakai paket: $ZipPath" -ForegroundColor Green

    # 1. Hentikan server Node standalone yang sedang berjalan (agar file tidak terkunci)
    Write-Host "Menghentikan server Wellen Production..."
    Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*standalone.cjs*" } |
        ForEach-Object {
            try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
        }
    Start-Sleep -Seconds 2

    # 2. Ekstrak ZIP ke folder sementara
    New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
    $ExtractDir = Join-Path $TempDir "extracted"
    Write-Host "Mengekstrak paket update..."
    Expand-Archive -LiteralPath $ZipPath -DestinationPath $ExtractDir -Force

    $SourceRoot = Join-Path $ExtractDir "wellen-produksi-windows"
    if (-not (Test-Path -LiteralPath $SourceRoot)) {
        $SourceRoot = $ExtractDir
    }

    # 3. Salin semua file kecuali data\ dan spk-local\agent\config.json
    Write-Host "Memperbarui file aplikasi (data & config.json aman tidak disentuh)..."
    $excludeConfig = (Join-Path $SourceRoot "spk-local\agent\config.json").ToLowerInvariant()
    $allFiles = Get-ChildItem -LiteralPath $SourceRoot -Recurse -File
    foreach ($f in $allFiles) {
        $rel = $f.FullName.Substring($SourceRoot.Length).TrimStart('\', '/')
        if ($rel -match '^(data[\\/]|spk-local[\\/]agent[\\/]config\.json$|\.watcher-state)') {
            continue
        }
        $dst = Join-Path $RootDir $rel
        $dstDir = Split-Path -Parent $dst
        if (-not (Test-Path -LiteralPath $dstDir)) {
            New-Item -ItemType Directory -Force -Path $dstDir | Out-Null
        }
        Copy-Item -LiteralPath $f.FullName -Destination $dst -Force
    }

    # 4. Jalankan kembali server produksi
    $StartBat = Join-Path $RootDir "START-PRODUKSI.bat"
    if (Test-Path -LiteralPath $StartBat) {
        Write-Host "Menyalakan kembali server Wellen Production..." -ForegroundColor Green
        Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "`"$StartBat`"" -WorkingDirectory $RootDir -WindowStyle Minimized
    }

    Write-Host ""
    Write-Host "[SELESAI] Aplikasi berhasil diperbarui! Tekan Ctrl+F5 di browser https://produksi.wellen.id/" -ForegroundColor Green
} finally {
    if (Test-Path -LiteralPath $TempDir) {
        Remove-Item -LiteralPath $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
