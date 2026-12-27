[CmdletBinding()]
param([string]$ConfigPath = '')
$ErrorActionPreference = 'Stop'
$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
if (-not $ConfigPath) { $ConfigPath = Join-Path $ScriptDir 'config.json' }
try {
    $config = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $root = Join-Path (Split-Path -Parent ([IO.Path]::GetFullPath($ConfigPath))) '.watcher-state'
    if ($config.stateDirectory) { $root = [IO.Path]::GetFullPath([string]$config.stateDirectory) }
    $states = @()
    if (Test-Path -LiteralPath $root) { $states = @(Get-ChildItem -LiteralPath $root -Filter state.json -Recurse -File) }
    foreach ($file in $states) {
        $s = Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
        Write-Host ('Folder: ' + $s.watchFolder)
        Write-Host ('State: ' + $file.FullName)
        $entries = @($s.files.PSObject.Properties | ForEach-Object { $_.Value })
        $entries | Group-Object status | Select-Object Name, Count | Format-Table -AutoSize
        $entries | Where-Object { $_.lastError } | Select-Object status, lastError, nextAttemptAt | Format-Table -Wrap
    }
    if (-not $states.Count) { Write-Host 'Belum ada state. Jalankan watcher terlebih dahulu.' }
} catch { Write-Error $_.Exception.Message; exit 1 }
