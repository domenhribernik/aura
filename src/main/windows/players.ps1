# What Windows' own media controls know, for players.js: a JSON line whenever
# something changes. Runs in the PowerShell 5.1 that comes with Windows, so nothing
# has to be installed. Keep this file ASCII: 5.1 reads it in the system's old encoding.
#
#   out  {"players":["id", ...]}             the players there are, when that changes
#        {"player":"id","status":"Playing","title":...,"updatedMs":...}
#   in   play-pause|next|previous <id>
#
# It ends when its input closes, so it can't outlive aura.
param([Parameter(Mandatory = $true)][string]$Covers)

$ErrorActionPreference = 'Stop'
$LOOK_EVERY_MS = 300
# A cover often comes after its title, sometimes the old one first: look again and
# again for a while, and now and then after that.
$COVER_SETTLES_MS = 6000
$COVER_EVERY_MS = 5000

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$Manager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$Properties = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$Stream = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1
} | Select-Object -First 1

function Wait-Operation($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(2000)) { throw 'Windows did not answer in time' }
  $task.Result
}

$utf8 = New-Object System.Text.UTF8Encoding $false
$out = New-Object System.IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8
$out.AutoFlush = $true
$in = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), $utf8
$sha = [System.Security.Cryptography.SHA1]::Create()

# Writes the cover to a file named after what is in it. Returns its URL, or null.
function Save-Cover($thumbnail) {
  if ($null -eq $thumbnail) { return $null }
  $source = Wait-Operation ($thumbnail.OpenReadAsync()) $Stream
  $reader = $asStream.Invoke($null, @($source))
  $memory = New-Object System.IO.MemoryStream
  try {
    $reader.CopyTo($memory)
  } finally {
    $reader.Dispose()
  }
  $bytes = $memory.ToArray()
  if ($bytes.Length -lt 4) { return $null }
  $type = if ($bytes[0] -eq 0x89) { 'png' } elseif ($bytes[0] -eq 0x52) { 'webp' } elseif ($bytes[0] -eq 0x42) { 'bmp' } else { 'jpg' }
  $name = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '').ToLower()
  $path = Join-Path $Covers "$name.$type"
  if (-not (Test-Path -LiteralPath $path)) { [System.IO.File]::WriteAllBytes($path, $bytes) }
  ([Uri]$path).AbsoluteUri
}

function Send-Command($line, $sessions) {
  $action, $id = $line -split ' ', 2
  $session = $sessions | Where-Object { $_.SourceAppUserModelId -eq $id } | Select-Object -First 1
  if ($null -eq $session) { return }
  $null = switch ($action) {
    'play-pause' { $session.TryTogglePlayPauseAsync() }
    'next' { $session.TrySkipNextAsync() }
    'previous' { $session.TrySkipPreviousAsync() }
  }
}

$media = Wait-Operation ($Manager::RequestAsync()) $Manager
$known = @{} # id -> its song, cover, and what was last said about it
$saidPlayers = $null
$clock = [System.Diagnostics.Stopwatch]::StartNew()
$command = $in.ReadLineAsync()

while ($true) {
  $sessions = @($media.GetSessions())
  $ids = @($sessions | ForEach-Object { $_.SourceAppUserModelId } | Select-Object -Unique)
  $said = ConvertTo-Json @{ players = $ids } -Compress
  if ($said -ne $saidPlayers) {
    $saidPlayers = $said
    $out.WriteLine($said)
    foreach ($id in @($known.Keys)) { if ($ids -notcontains $id) { $known.Remove($id) } }
  }

  foreach ($id in $ids) {
    $session = $sessions | Where-Object { $_.SourceAppUserModelId -eq $id } | Select-Object -First 1
    try {
      $now = $clock.ElapsedMilliseconds
      $song = Wait-Operation ($session.TryGetMediaPropertiesAsync()) $Properties
      $time = $session.GetTimelineProperties()
      $key = $song.Title, $song.Artist, $song.AlbumTitle -join "`n"
      $seen = $known[$id]
      if ($null -eq $seen) { $seen = $known[$id] = @{ key = $null; since = 0; art = $null; looked = 0; said = $null } }
      if ($seen.key -cne $key) {
        $seen.key = $key
        $seen.since = $now
        $seen.looked = -$COVER_EVERY_MS
      }
      $settling = $now - $seen.since -lt $COVER_SETTLES_MS
      if ($settling -or $now - $seen.looked -ge $COVER_EVERY_MS) {
        $seen.looked = $now
        $art = try { Save-Cover $song.Thumbnail } catch { $null }
        # No cover yet is not the same as no cover.
        if ($null -ne $art -or -not $settling) { $seen.art = $art }
      }
      $line = ConvertTo-Json -Compress ([ordered]@{
          player = $id
          status = "$($session.GetPlaybackInfo().PlaybackStatus)"
          title = $song.Title
          artist = $song.Artist
          album = $song.AlbumTitle
          artUrl = $seen.art
          lengthMs = ($time.EndTime - $time.StartTime).TotalMilliseconds
          positionMs = ($time.Position - $time.StartTime).TotalMilliseconds
          updatedMs = $time.LastUpdatedTime.ToUnixTimeMilliseconds()
        })
      if ($line -cne $seen.said) {
        $seen.said = $line
        $out.WriteLine($line)
      }
    } catch {
      # The player went away while we were asking. The next look will tell.
    }
  }

  while ($command.Wait($LOOK_EVERY_MS)) {
    if ($null -eq $command.Result) { exit 0 }
    try { Send-Command $command.Result $sessions } catch { }
    $command = $in.ReadLineAsync()
  }
}
