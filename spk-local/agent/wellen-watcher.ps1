# One PowerShell process for SPK and SJ. Each source retains its own durable queue.
[CmdletBinding()]
param([string]$ConfigPath = '', [switch]$Once)
$ErrorActionPreference = 'Stop'
$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
if (-not $ConfigPath) { $ConfigPath = Join-Path $ScriptDir 'config.json' }
$combinedLock = $null
try {
    $config = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $config.sources) {
        & (Join-Path $ScriptDir 'spk-watcher.ps1') -ConfigPath $ConfigPath -Once:$Once
        exit $LASTEXITCODE
    }
    $root = Join-Path (Split-Path -Parent ([IO.Path]::GetFullPath($ConfigPath))) '.watcher-state'
    [IO.Directory]::CreateDirectory($root) | Out-Null
    try { $combinedLock = [IO.File]::Open((Join-Path $root 'combined.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
    catch { throw 'Watcher gabungan sudah berjalan. Tutup jendela sebelumnya.' }
    $sources = @($config.sources | Where-Object { $_.enabled -ne $false })
    if (-not $sources.Count) { throw 'Tidak ada sumber SPK/SJ yang aktif.' }
    foreach ($source in $sources) {
        if ($source.documentType -notin @('spk', 'sj') -or -not $source.watchFolder) { throw 'Setiap sumber wajib memiliki documentType spk/sj dan watchFolder.' }
    }
    Write-Host ('Wellen Watcher - {0} sumber dalam satu proses. Ctrl+C untuk berhenti.' -f $sources.Count)
    do {
        foreach ($source in $sources) {
            $opts = @{}
            foreach ($p in $config.PSObject.Properties) { if ($p.Name -ne 'sources') { $opts[$p.Name] = $p.Value } }
            foreach ($p in $source.PSObject.Properties) { if ($p.Name -ne 'enabled') { $opts[$p.Name] = $p.Value } }
            try {
                & (Join-Path $ScriptDir 'spk-watcher.ps1') -ConfigPath $ConfigPath -InlineConfig (New-Object PSObject -Property $opts) -Once
                if ($LASTEXITCODE) { Write-Warning ('Sumber ' + $source.documentType + ' gagal. Sumber lain tetap diproses.') }
            } catch { Write-Warning ('Sumber ' + $source.documentType + ' belum dapat diproses: ' + $_.Exception.Message) }
        }
        if (-not $Once) {
            $seconds = if ($config.pollIntervalSeconds) { [Math]::Max(1, [int]$config.pollIntervalSeconds) } else { 5 }
            Start-Sleep -Seconds $seconds
        }
    } while (-not $Once)
} finally {
    if ($null -ne $combinedLock) { $combinedLock.Dispose() }
}
