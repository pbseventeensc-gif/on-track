# Wellen Print - source-preserving SPK watcher. Windows PowerShell 5.1 compatible.
[CmdletBinding()]
param(
    [string]$ConfigPath = '',
    [object]$InlineConfig,
    [switch]$Once,
    [switch]$ImportExisting
)
$ErrorActionPreference = 'Stop'
$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
if (-not $ConfigPath) { $ConfigPath = Join-Path $ScriptDir 'config.json' }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Get-Option($Name, $Default) {
    $property = $Config.PSObject.Properties[$Name]
    if ($null -ne $property) { return $property.Value }
    return $Default
}
function Get-Sha256([byte[]]$Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($Bytes))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function Get-UtcDate($Value) {
    # Newer PowerShell deserializes ISO dates into DateTime automatically; 5.1
    # keeps strings. Preserve the timezone in both cases, including after restart.
    if ($Value -is [DateTime]) { return $Value.ToUniversalTime() }
    return [DateTime]::Parse([string]$Value, [Globalization.CultureInfo]::InvariantCulture,
        [Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime()
}
function Write-Log([string]$Message, [string]$Level = 'INFO') {
    $line = '[{0}] [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message
    if ([IO.File]::Exists($LogFile) -and (Get-Item -LiteralPath $LogFile).Length -gt 5MB) {
        [IO.File]::Copy($LogFile, $LogFile + '.1', $true)
        [IO.File]::WriteAllText($LogFile, '', $Utf8)
    }
    [IO.File]::AppendAllText($LogFile, $line + [Environment]::NewLine, $Utf8)
    Write-Host $line
}
function Read-State([string]$File) {
    $parsed = [IO.File]::ReadAllText($File) | ConvertFrom-Json
    if ($parsed.schemaVersion -ne 2 -or $null -eq $parsed.files -or
        $parsed.watchFolder -ne $WatchFolder) {
        throw 'State watcher tidak sesuai folder/server atau format rusak.'
    }
    $entries = @{}
    foreach ($property in $parsed.files.PSObject.Properties) { $entries[$property.Name] = $property.Value }
    $pause = ''
    if ($parsed.serverPauseUntil) { $pause = (Get-UtcDate $parsed.serverPauseUntil).ToString('o') }
    return @{ schemaVersion = 2; watchFolder = $WatchFolder; serverUrl = $ServerUrl;
        initialized = [bool]$parsed.initialized; serverPauseUntil = $pause; files = $entries }
}
function Save-State {
    $temp = $StateFile + '.tmp'
    [IO.File]::WriteAllText($temp, ($State | ConvertTo-Json -Depth 12), $Utf8)
    if ([IO.File]::Exists($StateFile)) {
        [IO.File]::Replace($temp, $StateFile, $StateFile + '.bak')
    } else { [IO.File]::Move($temp, $StateFile) }
}
function Get-SourceFiles {
    $skipDir = '^(#recycle|#snapshot|@eaDir|\$RECYCLE\.BIN|System Volume Information|Terkirim|Duplikat|Gagal|\.watcher-state)$'
    $results = New-Object 'System.Collections.Generic.List[System.IO.FileInfo]'
    $queue = New-Object 'System.Collections.Generic.Queue[string]'
    $queue.Enqueue($WatchFolder)
    $isRoot = $true
    while ($queue.Count -gt 0) {
        $dir = $queue.Dequeue()
        try { $items = @(Get-ChildItem -LiteralPath $dir -ErrorAction Stop) }
        catch {
            $inner = if ($_.Exception.PSObject.Properties['ErrorRecord'] -and $_.Exception.ErrorRecord) { $_.Exception.ErrorRecord.Exception } else { $_.Exception }
            if (-not $isRoot -and ($inner -is [UnauthorizedAccessException] -or $_.CategoryInfo.Category -eq 'PermissionDenied')) { continue }
            throw
        }
        $isRoot = $false
        foreach ($item in $items) {
            if ($item.Attributes -band [IO.FileAttributes]::Hidden) { continue }
            if ($item -is [IO.DirectoryInfo]) {
                if ($IncludeSubfolders -and $item.Name -notmatch $skipDir) { $queue.Enqueue($item.FullName) }
            } elseif ($item -is [IO.FileInfo]) {
                if ($item.Extension -match '^\.(xlsx|xls|csv)$' -and -not $item.Name.StartsWith('~$')) { $results.Add($item) }
            }
        }
    }
    return @($results | Sort-Object LastWriteTimeUtc, FullName)
}
function Get-FileKey($File) { return $File.FullName.Substring($WatchFolder.Length).TrimStart([char[]]'\/') }
function Get-Signature($File) { return '{0}|{1}' -f $File.Length, $File.LastWriteTimeUtc.Ticks }
function Test-InDateWindow($File) {
    if ($null -ne $ImportFromDate -and $File.LastWriteTime.Date -lt $ImportFromDate) { return $false }
    if ($null -ne $ImportToDate -and $File.LastWriteTime.Date -gt $ImportToDate) { return $false }
    return $true
}
function New-Entry($File, [bool]$Baseline) {
    return [pscustomobject]@{
        signature = (Get-Signature $File); firstSeenAt = [DateTime]::UtcNow.ToString('o');
        baselinePending = $Baseline; hash = ''; acceptedHash = ''; status = 'pending';
        attempts = 0; nextAttemptAt = ''; lastError = ''; processedAt = ''; spkNumbers = @()
    }
}
function Read-StableBytes($File) {
    $stream = [IO.File]::Open($File.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::None)
    try {
        if ($stream.Length -gt 10MB) { throw 'Ukuran file melebihi batas 10 MB.' }
        $memory = New-Object IO.MemoryStream
        try { $stream.CopyTo($memory); return ,$memory.ToArray() }
        finally { $memory.Dispose() }
    } finally { $stream.Dispose() }
}
function Send-SpkFile($File, [byte[]]$Bytes) {
    $endpoint = if ($DocumentType -eq 'sj') { '/sj-local/api/auto-import' } else { '/spk-local/api/auto-import' }
    $request = [Net.HttpWebRequest]::Create($ServerUrl + $endpoint)
    $request.Method = 'POST'; $request.ContentType = 'application/octet-stream'
    $request.ContentLength = $Bytes.Length; $request.Timeout = $RequestTimeoutSeconds * 1000
    $request.ReadWriteTimeout = $RequestTimeoutSeconds * 1000
    # Do not forward the agent key to a different host through redirects.
    $request.AllowAutoRedirect = $false
    $request.Headers.Add('X-SPK-Agent-Key', $ApiKey)
    $request.Headers.Add('X-Filename', [Uri]::EscapeDataString($File.Name))
    $request.Headers.Add('X-Designer-Name', [Uri]::EscapeDataString($DesignerName))
    $request.Headers.Add('X-Pinggy-No-Screen', '1')
    $request.Headers.Add('X-Tunnel-Skip-AntiPhishing-Page', 'true')
    try {
        $stream = $request.GetRequestStream()
        try { $stream.Write($Bytes, 0, $Bytes.Length) } finally { $stream.Dispose() }
        try { $response = $request.GetResponse() }
        catch [Net.WebException] {
            if ($null -eq $_.Exception.Response) { throw }
            $response = $_.Exception.Response
        }
        try {
            $reader = New-Object IO.StreamReader($response.GetResponseStream(), [Text.Encoding]::UTF8)
            try { $body = $reader.ReadToEnd() } finally { $reader.Dispose() }
            return @{ code = [int]$response.StatusCode; body = $body; retryAfter = $response.Headers['Retry-After'] }
        } finally { $response.Dispose() }
    } finally { $request.Abort() }
}
function Run-Cycle {
    $files = @(Get-SourceFiles)
    $changed = $false
    $hasDateFilter = ($null -ne $ImportFromDate -or $null -ne $ImportToDate)
    if (-not $State.initialized) {
        $inCount = 0; $skipCount = 0
        foreach ($file in $files) {
            $inWindow = Test-InDateWindow $file
            if ($hasDateFilter -and -not $inWindow) {
                $entry = New-Entry $file $false
                $entry.status = 'baseline'
                $State.files[(Get-FileKey $file)] = $entry
                $skipCount++
            } else {
                $asBaseline = if ($hasDateFilter) { $false } else { $FirstRunMode -eq 'ignoreExisting' }
                $State.files[(Get-FileKey $file)] = New-Entry $file $asBaseline
                $inCount++
            }
        }
        $State.initialized = $true
        Save-State
        if ($hasDateFilter) {
            Write-Log ('Inisialisasi {0} file ({1} masuk filter tanggal, {2} di luar tanggal langsung dilewati). File asli tetap.' -f $files.Count, $inCount, $skipCount)
        } else {
            Write-Log ('Inisialisasi {0} file; mode {1}. File asli tetap.' -f $files.Count, $FirstRunMode)
        }
    }
    $promoted = 0
    foreach ($file in $files) {
        $key = Get-FileKey $file
        $sig = Get-Signature $file
        $inWindow = Test-InDateWindow $file
        if (-not $State.files.ContainsKey($key)) {
            $entry = New-Entry $file $false
            if ($hasDateFilter -and -not $inWindow) { $entry.status = 'baseline' }
            elseif (-not $inWindow) { $entry.baselinePending = $true }
            $State.files[$key] = $entry
            $changed = $true
        } elseif ($State.files[$key].signature -ne $sig) {
            $entry = $State.files[$key]
            $entry.signature = $sig; $entry.firstSeenAt = [DateTime]::UtcNow.ToString('o')
            if ($hasDateFilter -and -not $inWindow) {
                $entry.status = 'baseline'; $entry.baselinePending = $false
            } else {
                $entry.status = 'pending'; $entry.baselinePending = (-not $inWindow)
            }
            $entry.attempts = 0; $entry.nextAttemptAt = ''; $entry.lastError = ''
            $changed = $true
        } elseif ($hasDateFilter -and $inWindow) {
            $entry = $State.files[$key]
            if ($entry.status -eq 'baseline' -or $entry.baselinePending -eq $true) {
                $entry.status = 'pending'; $entry.baselinePending = $false; $entry.acceptedHash = ''
                $entry.attempts = 0; $entry.nextAttemptAt = ''; $entry.lastError = ''
                $changed = $true; $promoted++
            }
        } elseif ($hasDateFilter -and -not $inWindow) {
            $entry = $State.files[$key]
            if ($entry.status -eq 'pending' -and -not $entry.acceptedHash) {
                $entry.status = 'baseline'; $entry.baselinePending = $false
                $changed = $true
            }
        }
    }
    if ($promoted -gt 0) { Write-Log ('Filter tanggal aktif: {0} file masuk antrean kirim.' -f $promoted) }
    # Commit discoveries before sending so restart/outage cannot lose the queue.
    if ($changed) { Save-State }
    $attempted = 0
    $localChanged = $false
    foreach ($file in $files) {
        $key = Get-FileKey $file; $entry = $State.files[$key]
        if ($entry.status -ne 'pending') { continue }
        $now = [DateTime]::UtcNow
        if (($now - (Get-UtcDate $entry.firstSeenAt)).TotalSeconds -lt $StabilitySeconds) { continue }
        if ($entry.nextAttemptAt -and $now -lt (Get-UtcDate $entry.nextAttemptAt)) { continue }
        if ($file.Length -gt 10MB) {
            $entry.status = 'rejected'; $entry.lastError = 'Ukuran file melebihi batas 10 MB.'
            Save-State; Write-Log ($file.Name + ': ' + $entry.lastError) 'ERROR'; continue
        }
        # Baseline is local-only and may continue while the internet is down.
        if (-not $entry.baselinePending) {
            if ($attempted -ge $MaxFilesPerCycle) { break }
            if ($State.serverPauseUntil -and $now -lt (Get-UtcDate $State.serverPauseUntil)) { continue }
        }
        try { [byte[]]$bytes = Read-StableBytes $file }
        catch {
            $entry.lastError = 'File belum bisa dibaca; menunggu file ditutup atau NAS tersambung.'
            continue
        }
        $afterRead = Get-Item -LiteralPath $file.FullName
        if ((Get-Signature $afterRead) -ne $entry.signature) { continue }
        $hash = Get-Sha256 $bytes
        $entry.hash = $hash
        if ($entry.baselinePending -or $hash -eq $entry.acceptedHash) {
            if ($entry.baselinePending) { $entry.status = 'baseline' } else { $entry.status = 'unchanged' }
            $entry.baselinePending = $false; $entry.acceptedHash = $hash; $entry.lastError = ''
            $localChanged = $true; continue
        }
        $attempted++; $entry.attempts++
        # A crash after HTTP success may retry; server upserts by SPK number.
        Save-State
        try {
            $result = Send-SpkFile $file $bytes
            $parsed = $null
            try { $parsed = $result.body | ConvertFrom-Json } catch {}
            $numbers = @(@($parsed.imported) + @($parsed.updated) + @($parsed.skipped) | Where-Object { $_ })
            if ($result.code -eq 200 -and $null -ne $parsed -and $parsed.ok -eq $true -and $numbers.Count -gt 0) {
                $entry.status = 'sent'; $entry.acceptedHash = $hash; $entry.lastError = ''
                $entry.nextAttemptAt = ''; $entry.processedAt = [DateTime]::UtcNow.ToString('o')
                $entry.spkNumbers = $numbers
                $State.serverPauseUntil = ''
                Save-State
                Write-Log ('BERHASIL: {0}; baru {1}, update {2}, sama {3}. File asli tetap.' -f $file.Name, @($parsed.imported).Count, @($parsed.updated).Count, @($parsed.skipped).Count) 'OK'
                if (@($parsed.errors).Count -gt 0 -or @($parsed.warnings).Count -gt 0) {
                    Write-Log ($file.Name + ': server mengembalikan peringatan; periksa hasil import.') 'WARN'
                }
                continue
            }
            if ($result.code -in @(400, 413, 415, 422)) {
                $entry.status = 'rejected'
                $entry.lastError = if ($parsed -and $parsed.error) { [string]$parsed.error } else { 'File ditolak server: HTTP ' + $result.code }
                Save-State; Write-Log ($file.Name + ': ' + $entry.lastError + '. Perbaiki file untuk mencoba ulang.') 'ERROR'
                continue
            }
            $message = 'HTTP {0}; file tetap dalam antrean.' -f $result.code
            $retrySeconds = 0
            if ($result.code -in @(401, 403)) { $message = 'API key/akses ditolak. Periksa config.json; antrean dijeda 5 menit.'; $retrySeconds = 300 }
            if ($result.code -eq 429) {
                $seconds = 0
                if ([int]::TryParse([string]$result.retryAfter, [ref]$seconds)) { $retrySeconds = [Math]::Min(3600, [Math]::Max(5, $seconds)) }
            }
        } catch {
            $message = 'Koneksi/response gagal; file tetap dalam antrean.'
            $retrySeconds = 0
        }
        $delay = [Math]::Max($retrySeconds, [Math]::Min(300, $RetryBaseSeconds * [Math]::Pow(2, [Math]::Min(8, $entry.attempts - 1))))
        $entry.nextAttemptAt = [DateTime]::UtcNow.AddSeconds($delay).ToString('o'); $entry.lastError = $message
        $State.serverPauseUntil = $entry.nextAttemptAt
        Save-State; Write-Log ($file.Name + ': ' + $message + ' Retry dalam ' + $delay + ' detik.') 'WARN'
        break
    }
    if ($localChanged) { Save-State }
    $counts = @{}
    foreach ($entry in $State.files.Values) {
        if (-not $counts.ContainsKey($entry.status)) { $counts[$entry.status] = 0 }
        $counts[$entry.status]++
    }
    $status = @{ at = [DateTime]::UtcNow.ToString('o'); filesOnSource = $files.Count;
        counts = $counts; serverPauseUntil = $State.serverPauseUntil; stateFile = $StateFile }
    [IO.File]::WriteAllText((Join-Path $StateDir 'status.json'), ($status | ConvertTo-Json -Depth 5), $Utf8)
}

$lock = $null
try {
    if ($null -ne $InlineConfig) {
        if ($InlineConfig -is [Collections.IDictionary]) { $Config = New-Object PSObject -Property $InlineConfig }
        else { $Config = $InlineConfig }
    }
    else {
        if (-not (Test-Path -LiteralPath $ConfigPath)) { throw 'config.json belum ada. Salin config.spk-dm.example.json lalu isi konfigurasi.' }
        $Config = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($Config.PSObject.Properties['sources'] -and $Config.sources) {
            $combinedScript = Join-Path $ScriptDir 'wellen-watcher.ps1'
            if (-not (Test-Path -LiteralPath $combinedScript)) { throw 'Config memakai "sources", tetapi wellen-watcher.ps1 tidak ditemukan di folder agent.' }
            & $combinedScript -ConfigPath $ConfigPath -Once:$Once
            exit $LASTEXITCODE
        }
    }
    $DocumentType = [string](Get-Option 'documentType' 'spk')
    if ($DocumentType -notin @('spk', 'sj')) { throw 'documentType harus spk atau sj.' }
    $ServerUrl = ([string]$Config.serverUrl).Trim().TrimEnd('/')
    $ApiKey = ([string]$Config.apiKey).Trim()
    $WatchFolder = ([string]$Config.watchFolder).Trim()
    if (-not $ServerUrl -or -not $ApiKey -or -not $WatchFolder) { throw 'serverUrl, apiKey, dan watchFolder wajib diisi.' }
    $uri = [Uri]$ServerUrl
    if (-not $uri.IsAbsoluteUri -or $uri.UserInfo -or $uri.Query -or $uri.Fragment -or
        ($uri.Scheme -ne 'https' -and -not ($uri.Scheme -eq 'http' -and $uri.IsLoopback))) {
        throw 'Gunakan URL HTTPS untuk server internet, atau HTTP loopback untuk localhost.'
    }
    if ($env:OS -eq 'Windows_NT') {
        $WatchFolder = $WatchFolder.Replace('/', '\')
        if ($WatchFolder -match '^\d+\.\d+\.\d+\.\d+\\') { $WatchFolder = '\\' + $WatchFolder }
        if ($WatchFolder.StartsWith('\\')) { $WatchFolder = '\\' + (($WatchFolder -split '\\+' | Where-Object { $_ }) -join '\') }
        if ($WatchFolder -match '^[A-Za-z]:$') { $WatchFolder += '\' }
    }
    $WatchFolder = [IO.Path]::GetFullPath($WatchFolder)
    if ($WatchFolder.Length -gt 3) { $WatchFolder = $WatchFolder.TrimEnd([char[]]'\/') }
    if (-not (Test-Path -LiteralPath $WatchFolder -PathType Container)) { throw 'Folder sumber tidak dapat diakses. Periksa path dan login NAS melalui Windows Explorer.' }
    $PollSeconds = [int](Get-Option 'pollIntervalSeconds' 5)
    $StabilitySeconds = [int](Get-Option 'stabilitySeconds' 5)
    $MaxFilesPerCycle = [int](Get-Option 'maxFilesPerCycle' 10)
    $RetryBaseSeconds = [int](Get-Option 'retryBaseSeconds' 10)
    $RequestTimeoutSeconds = [int](Get-Option 'requestTimeoutSeconds' 30)
    $IncludeSubfolders = [bool](Get-Option 'includeSubfolders' $false)
    $FirstRunMode = [string](Get-Option 'firstRunMode' 'ignoreExisting')
    if ($ImportExisting) { $FirstRunMode = 'importExisting' }
    if ($FirstRunMode -notin @('ignoreExisting', 'importExisting')) { throw 'firstRunMode harus ignoreExisting atau importExisting.' }
    $ImportFromDateRaw = ([string](Get-Option 'importFromDate' '')).Trim()
    $ImportFromDate = $null
    if ($ImportFromDateRaw) {
        $parsedFrom = [DateTime]::MinValue
        if (-not [DateTime]::TryParseExact($ImportFromDateRaw, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$parsedFrom)) {
            throw 'Format importFromDate harus YYYY-MM-DD (contoh: 2026-12-10).'
        }
        $ImportFromDate = $parsedFrom.Date
    }
    $ImportToDateRaw = ([string](Get-Option 'importToDate' '')).Trim()
    $ImportToDate = $null
    if ($ImportToDateRaw) {
        $parsedTo = [DateTime]::MinValue
        if (-not [DateTime]::TryParseExact($ImportToDateRaw, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$parsedTo)) {
            throw 'Format importToDate harus YYYY-MM-DD (contoh: 2026-12-10).'
        }
        $ImportToDate = $parsedTo.Date
    }
    if ($null -ne $ImportFromDate -and $null -ne $ImportToDate -and $ImportFromDate -gt $ImportToDate) {
        throw 'importFromDate tidak boleh lebih besar dari importToDate.'
    }
    if ($PollSeconds -lt 1 -or $StabilitySeconds -lt 0 -or $MaxFilesPerCycle -lt 1 -or $MaxFilesPerCycle -gt 100 -or $RetryBaseSeconds -lt 1 -or $RequestTimeoutSeconds -lt 1) { throw 'Interval/timeout harus positif; maxFilesPerCycle antara 1 dan 100.' }
    $DesignerName = [string](Get-Option 'designerName' '')
    if (-not $DesignerName.Trim()) { $DesignerName = [Environment]::MachineName }
    # Tunnel URLs can change. The source identity, not the URL, owns the durable queue.
    $scopeKey = $WatchFolder.ToLowerInvariant()
    if ($DocumentType -eq 'sj') { $scopeKey = 'sj|' + $scopeKey }
    $scope = Get-Sha256 ($Utf8.GetBytes($scopeKey))
    $stateRoot = [string](Get-Option 'stateDirectory' (Join-Path (Split-Path -Parent ([IO.Path]::GetFullPath($ConfigPath))) '.watcher-state'))
    $StateDir = Join-Path ([IO.Path]::GetFullPath($stateRoot)) $scope.Substring(0, 16)
    [IO.Directory]::CreateDirectory($StateDir) | Out-Null
    $StateFile = Join-Path $StateDir 'state.json'; $LogFile = Join-Path $StateDir 'watcher.log'
    try { $lock = [IO.File]::Open((Join-Path $StateDir 'watcher.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
    catch { throw 'Watcher untuk folder/server ini sudah berjalan. Tutup watcher sebelumnya.' }
    $State = @{ schemaVersion = 2; watchFolder = $WatchFolder; serverUrl = $ServerUrl;
        initialized = $false; serverPauseUntil = ''; files = @{} }
    if ([IO.File]::Exists($StateFile)) {
        try { $State = Read-State $StateFile }
        catch {
            if (-not [IO.File]::Exists($StateFile + '.bak')) { throw 'State rusak; hentikan dan pulihkan backup state. Jangan hapus state untuk mencoba ulang.' }
            $State = Read-State ($StateFile + '.bak')
            Write-Log 'State dipulihkan dari backup lokal.' 'WARN'
        }
    }
    if ($ImportExisting -and $State.initialized) { throw 'ImportExisting hanya untuk inisialisasi baru. Gunakan config import awal dengan stateDirectory terpisah.' }
    Write-Log ('Folder: {0}; server: {1}; maks {2} file/siklus. File asli tidak dipindah/dihapus.' -f $WatchFolder, $ServerUrl, $MaxFilesPerCycle)
    Write-Log ('State lokal: ' + $StateDir)
    do {
        try { Run-Cycle }
        catch {
            Write-Log ('Siklus gagal: ' + $_.Exception.Message) 'ERROR'
            if ($Once) { throw }
        }
        if (-not $Once) { Start-Sleep -Seconds $PollSeconds }
    } while (-not $Once)
} catch {
    Write-Error $_.Exception.Message
    exit 1
} finally {
    if ($null -ne $lock) { $lock.Dispose() }
}
