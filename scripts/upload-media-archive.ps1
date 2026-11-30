param(
  [Parameter(Mandatory = $true)]
  [string]$ArchivePath,
  [string]$BaseUrl = 'https://nomadicpaws.co',
  [int]$MaxItems = 0
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Net.Http

$photoTypes = @{
  '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png' = 'image/png'
  '.heic' = 'image/heic'; '.heif' = 'image/heif'; '.webp' = 'image/webp'
}
$videoTypes = @{
  '.mov' = 'video/quicktime'; '.mp4' = 'video/mp4'; '.m4v' = 'video/x-m4v'
}

function Invoke-JsonPost {
  param([System.Net.Http.HttpClient]$Client, [hashtable]$Body, [string]$Token = '')
  $request = [System.Net.Http.HttpRequestMessage]::new('POST', "$BaseUrl/api/web-media-upload")
  if ($Token) { $request.Headers.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $Token) }
  $request.Content = [System.Net.Http.StringContent]::new(($Body | ConvertTo-Json -Compress), [Text.Encoding]::UTF8, 'application/json')
  $response = $Client.SendAsync($request).GetAwaiter().GetResult()
  $text = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  if (-not $response.IsSuccessStatusCode) {
    try { $message = ($text | ConvertFrom-Json).error } catch { $message = $text }
    throw "HTTP $([int]$response.StatusCode): $message"
  }
  return $text | ConvertFrom-Json
}

$secureCode = Read-Host 'Private upload code' -AsSecureString
$codePointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureCode)
try { $accessCode = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($codePointer) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($codePointer) }

$handler = [System.Net.Http.HttpClientHandler]::new()
$client = [System.Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromMinutes(20)
$archive = $null

try {
  $signedIn = Invoke-JsonPost $client @{ action = 'sign-in'; accessCode = $accessCode }
  $accessCode = $null
  $token = [string]$signedIn.token
  $null = Invoke-JsonPost $client @{ action = 'prepare' } $token

  $archive = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $ArchivePath))
  $entries = @($archive.Entries | Where-Object {
    $_.Name -and (($photoTypes.ContainsKey([IO.Path]::GetExtension($_.Name).ToLowerInvariant())) -or ($videoTypes.ContainsKey([IO.Path]::GetExtension($_.Name).ToLowerInvariant())))
  })
  if ($MaxItems -gt 0) { $entries = @($entries | Select-Object -First $MaxItems) }
  $uploaded = 0; $duplicates = 0; $failed = 0; $index = 0
  Write-Output "READY|$($entries.Count)"

  foreach ($entry in $entries) {
    $index++
    $extension = [IO.Path]::GetExtension($entry.Name).ToLowerInvariant()
    $kind = if ($videoTypes.ContainsKey($extension)) { 'video' } else { 'photo' }
    $contentType = if ($kind -eq 'video') { $videoTypes[$extension] } else { $photoTypes[$extension] }
    Write-Output "START|$index|$($entries.Count)|$($entry.Name)"
    try {
      $started = Invoke-JsonPost $client @{
        action = 'create-upload'; originalName = $entry.Name
        displayName = [IO.Path]::GetFileNameWithoutExtension($entry.Name)
        contentType = $contentType; byteSize = [long]$entry.Length; kind = $kind
      } $token
      if ($started.mode -eq 'duplicate') {
        $duplicates++
        Write-Output "DUPLICATE|$index|$($entry.Name)"
        continue
      }

      $stream = $entry.Open()
      try {
        $content = [System.Net.Http.StreamContent]::new($stream)
        $content.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::new($contentType)
        $content.Headers.ContentLength = [long]$entry.Length
        $put = $client.PutAsync([string]$started.uploadUrl, $content).GetAwaiter().GetResult()
        if (-not $put.IsSuccessStatusCode) {
          $putMessage = $put.Content.ReadAsStringAsync().GetAwaiter().GetResult()
          throw "Cloud storage returned HTTP $([int]$put.StatusCode): $putMessage"
        }
      } finally { if ($content) { $content.Dispose() }; $stream.Dispose() }

      $null = Invoke-JsonPost $client @{ action = 'finish-upload'; uploadId = [string]$started.uploadId } $token
      $uploaded++
      Write-Output "UPLOADED|$index|$($entry.Name)"
    } catch {
      $failed++
      Write-Output "FAILED|$index|$($entry.Name)|$($_.Exception.Message)"
    }
  }
  Write-Output "FINISHED|$uploaded|$duplicates|$failed|$($entries.Count)"
  if ($failed -gt 0) { exit 2 }
} finally {
  if ($archive) { $archive.Dispose() }
  $client.Dispose()
}
