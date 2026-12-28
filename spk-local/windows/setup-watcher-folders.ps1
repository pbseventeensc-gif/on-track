# Wellen Production - Helper Konfigurasi Folder NAS (SPK & SJ) untuk Watcher
# Menulis spk-local\agent\config.json dengan escaping path yang benar otomatis.
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$DataDir = Join-Path $RootDir "data"
$AgentDir = Join-Path $RootDir "spk-local\agent"
$ConfigPath = Join-Path $AgentDir "config.json"
$KeyFile = Join-Path $DataDir "agent-key.txt"

Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "  Atur Folder NAS (SPK & SJ) - Wellen Watcher    " -ForegroundColor Cyan
Write-Host "=================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Baca config lama jika ada
$Existing = $null
if (Test-Path -LiteralPath $ConfigPath) {
    try {
        $Existing = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
    } catch {
        Write-Warning "config.json lama tidak terbaca dan akan dibuat ulang."
    }
}

# 2. Pertahankan serverUrl & apiKey dari config.json yang sudah ada (default cloud produksi)
$DefaultServerUrl = if ($Existing -and $Existing.serverUrl -and ([string]$Existing.serverUrl).Trim()) {
    ([string]$Existing.serverUrl).Trim().TrimEnd('/')
} else {
    "https://produksi.wellen.id"
}

$DefaultApiKey = ""
if ($Existing -and $Existing.apiKey -and ([string]$Existing.apiKey).Trim()) {
    $DefaultApiKey = ([string]$Existing.apiKey).Trim()
} elseif (Test-Path -LiteralPath $KeyFile) {
    $DefaultApiKey = (Get-Content -LiteralPath $KeyFile -Raw -Encoding UTF8).Trim()
}

Write-Host "--- Server Tujuan & API Key ---" -ForegroundColor Green
$srvIn = Read-Host "Server URL (Enter = $DefaultServerUrl)"
$ServerUrl = if ([string]::IsNullOrWhiteSpace($srvIn)) { $DefaultServerUrl } else { $srvIn.Trim().TrimEnd('/') }

$keyHint = if ($DefaultApiKey) {
    $kLen = $DefaultApiKey.Length
    if ($kLen -gt 10) {
        $DefaultApiKey.Substring(0, 6) + "..." + $DefaultApiKey.Substring($kLen - 4)
    } else {
        "(tersimpan)"
    }
} else {
    "(belum diisi)"
}
$keyIn = Read-Host "API Key (Enter = pakai $keyHint)"
$ApiKey = if ([string]::IsNullOrWhiteSpace($keyIn)) { $DefaultApiKey } else { $keyIn.Trim() }

if (-not $ApiKey) {
    Write-Host "[ERROR] API key belum diisi dan data\agent-key.txt tidak ditemukan." -ForegroundColor Red
    exit 1
}

$DefaultSpk = "\\192.168.1.21\NashWellenDM\Data_Spk\SPK DM"
$DefaultSj = "\\192.168.1.21\NashWellenDM\DATA SURAT JALAN"
if ($Existing -and $Existing.sources) {
    foreach ($s in $Existing.sources) {
        if ($s.documentType -eq "spk" -and $s.watchFolder) { $DefaultSpk = [string]$s.watchFolder }
        if ($s.documentType -eq "sj" -and $s.watchFolder) { $DefaultSj = [string]$s.watchFolder }
    }
} elseif ($Existing -and $Existing.watchFolder) {
    $DefaultSpk = [string]$Existing.watchFolder
}

function Open-FolderPicker([string]$Title, [string]$Initial) {
    try {
        Add-Type -AssemblyName System.Windows.Forms | Out-Null
        $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
        $dlg.Description = $Title
        $dlg.ShowNewFolderButton = $false
        if ($Initial -and (Test-Path -LiteralPath $Initial -PathType Container)) {
            $dlg.SelectedPath = $Initial
        }
        $result = $dlg.ShowDialog()
        if ($result -eq [System.Windows.Forms.DialogResult]::OK) {
            return $dlg.SelectedPath
        }
    } catch {
        Write-Warning "Dialog pilih folder tidak tersedia di sesi ini: $($_.Exception.Message)"
    }
    return ""
}

function Get-NasHost([string]$FolderPath) {
    if ($FolderPath -match '^\\\\([^\\]+)') { return $Matches[1] }
    return ""
}

function Pick-Folder([string]$Label, [string]$DefaultPath, [bool]$Optional = $false) {
    while ($true) {
        Write-Host ""
        Write-Host "--- $Label ---" -ForegroundColor Green
        Write-Host "Default saat ini : $DefaultPath"
        $optHint = if ($Optional) { " | ketik '-' untuk menonaktifkan" } else { "" }
        Write-Host "Paste path dari Windows Explorer, ketik 'B' untuk Browse, atau tekan Enter pakai default$optHint."
        $ans = Read-Host "Path"
        $chosen = if ($null -eq $ans) { "" } else { $ans.Trim().Trim('"') }

        if ($Optional -and $chosen -eq "-") {
            return ""
        }
        if ($chosen -eq "B" -or $chosen -eq "b") {
            $picked = Open-FolderPicker -Title "Pilih $Label" -Initial $DefaultPath
            if (-not $picked) {
                Write-Host "Batal memilih folder, silakan coba lagi." -ForegroundColor Yellow
                continue
            }
            $chosen = $picked
        } elseif (-not $chosen) {
            $chosen = $DefaultPath
        }

        if ($chosen -match '^\d+\.\d+\.\d+\.\d+\\') { $chosen = "\\" + $chosen }
        if ($chosen.StartsWith("\\")) {
            $chosen = "\\" + (($chosen -split '\\+' | Where-Object { $_ }) -join '\')
        }

        Write-Host "Memeriksa akses ke: $chosen ..." -NoNewline
        if (Test-Path -LiteralPath $chosen -PathType Container) {
            Write-Host " [OK]" -ForegroundColor Green
            return $chosen
        }

        Write-Host " [GAGAL / BELUM LOGIN NAS]" -ForegroundColor Red
        $nasHost = Get-NasHost $chosen
        if ($nasHost) {
            $openAns = Read-Host "Buka \\$nasHost di Windows Explorer untuk login NAS? (Y/N)"
            if ($openAns -match '^[Yy]') {
                Start-Process explorer.exe "\\$nasHost"
                Read-Host "Login NAS (centang Remember my credentials), lalu tekan Enter untuk cek ulang"
                if (Test-Path -LiteralPath $chosen -PathType Container) {
                    Write-Host "Akses NAS berhasil! [OK]" -ForegroundColor Green
                    return $chosen
                }
                Write-Host "Masih belum bisa diakses." -ForegroundColor Red
            }
        }
        $saveAnyway = Read-Host "Tetap simpan path ini? (Y = simpan / Enter = ulangi)"
        if ($saveAnyway -match '^[Yy]') {
            return $chosen
        }
    }
}

$SpkFolder = Pick-Folder -Label "Folder SPK (Excel)" -DefaultPath $DefaultSpk -Optional $false
$SjFolder = Pick-Folder -Label "Folder Surat Jalan / SJ (opsional)" -DefaultPath $DefaultSj -Optional $true

$TodayStr = (Get-Date).ToString("yyyy-MM-dd")
$Plus2Str = (Get-Date).AddDays(2).ToString("yyyy-MM-dd")

Write-Host ""
Write-Host "--- Rentang Tanggal File (berdasarkan tanggal ubah file di NAS) ---" -ForegroundColor Green
$fromIn = Read-Host "Tanggal mulai YYYY-MM-DD (Enter = $TodayStr)"
$ImportFromDate = if ([string]::IsNullOrWhiteSpace($fromIn)) { $TodayStr } else { $fromIn.Trim() }
$parsedDate = [DateTime]::MinValue
if (-not [DateTime]::TryParseExact($ImportFromDate, "yyyy-MM-dd", [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$parsedDate)) {
    Write-Host "[ERROR] Format tanggal mulai harus YYYY-MM-DD (contoh: $TodayStr)." -ForegroundColor Red
    exit 1
}

$toIn = Read-Host "Tanggal akhir YYYY-MM-DD (Enter = $Plus2Str | ketik '-' tanpa batas akhir)"
if ($toIn.Trim() -eq "-") {
    $ImportToDate = ""
} else {
    $ImportToDate = if ([string]::IsNullOrWhiteSpace($toIn)) { $Plus2Str } else { $toIn.Trim() }
    if (-not [DateTime]::TryParseExact($ImportToDate, "yyyy-MM-dd", [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$parsedDate)) {
        Write-Host "[ERROR] Format tanggal akhir harus YYYY-MM-DD (contoh: $Plus2Str)." -ForegroundColor Red
        exit 1
    }
}

$Sources = New-Object System.Collections.Generic.List[object]
$Sources.Add([ordered]@{
    documentType      = "spk"
    watchFolder       = $SpkFolder
    includeSubfolders = $false
    importFromDate    = $ImportFromDate
    importToDate      = $ImportToDate
})
if ($SjFolder) {
    $Sources.Add([ordered]@{
        documentType      = "sj"
        watchFolder       = $SjFolder
        includeSubfolders = $true
        importFromDate    = $ImportFromDate
        importToDate      = $ImportToDate
    })
}

$Config = [ordered]@{
    serverUrl             = $ServerUrl
    apiKey                = $ApiKey
    pollIntervalSeconds   = 5
    stabilitySeconds      = 5
    firstRunMode          = "importExisting"
    maxFilesPerCycle      = 10
    retryBaseSeconds      = 10
    requestTimeoutSeconds = 30
    sources               = $Sources.ToArray()
}

[IO.Directory]::CreateDirectory($AgentDir) | Out-Null
[IO.File]::WriteAllText($ConfigPath, ($Config | ConvertTo-Json -Depth 6) + [Environment]::NewLine, $Utf8NoBom)

Write-Host ""
Write-Host "=================================================" -ForegroundColor Green
Write-Host "  BERHASIL! config.json sudah disimpan." -ForegroundColor Green
Write-Host "=================================================" -ForegroundColor Green
Write-Host "Lokasi  : $ConfigPath"
Write-Host "Server  : $ServerUrl"
Write-Host "SPK     : $SpkFolder"
if ($SjFolder) { Write-Host "SJ      : $SjFolder" } else { Write-Host "SJ      : (nonaktif)" }
Write-Host "Tanggal : $ImportFromDate s/d $(if ($ImportToDate) { $ImportToDate } else { 'tanpa batas' })"
Write-Host ""
Write-Host "Selanjutnya, jalankan JALANKAN-WATCHER.bat (klik 2x biasa, BUKAN Run as Administrator)." -ForegroundColor Cyan
