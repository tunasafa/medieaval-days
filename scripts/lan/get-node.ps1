# Downloads the current Node.js 24 LTS for Windows from nodejs.org into <Root>\.runtime\node, for
# Start LAN.cmd on a computer without Node.js. The archive is checked against the SHA-256 sums
# nodejs.org publishes, and only a complete, checked copy takes the place of an old one.
# Exit code 0 when Node.js is ready; otherwise a message says what went wrong.
param([Parameter(Mandatory = $true)][string]$Root)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'        # the progress bar slows Windows PowerShell 5 downloads to a crawl
$line = 24

function Stop-WithMessage([string]$message) {
    Write-Host ''
    Write-Host $message
    exit 1
}

try {
    # Windows PowerShell 5 may still offer only old TLS versions by default; nodejs.org needs 1.2.
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch { }

# A 32-bit PowerShell on 64-bit Windows reports x86 and keeps the real processor in PROCESSOR_ARCHITEW6432.
$processor = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$arch = switch ($processor) { 'AMD64' { 'x64' } 'ARM64' { 'arm64' } default { $null } }
if (-not $arch) { Stop-WithMessage "There is no ready-made Node.js for this processor ($processor). Install Node.js from https://nodejs.org/ and start again." }

$runtime = Join-Path $Root '.runtime'
$work = Join-Path $runtime 'download'
$base = "https://nodejs.org/dist/latest-v$line.x"
try {
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $work | Out-Null
} catch { Stop-WithMessage "Could not write to $runtime." }

Write-Host "First start: downloading Node.js $line for this computer (40 to 60 MB)..."
$sumsFile = Join-Path $work 'SHASUMS256.txt'
try { Invoke-WebRequest -Uri "$base/SHASUMS256.txt" -OutFile $sumsFile -UseBasicParsing }
catch { Stop-WithMessage 'Could not reach nodejs.org. Check the internet connection and start again.' }

$entry = Get-Content -LiteralPath $sumsFile | ForEach-Object {
    if ($_ -match "^([0-9a-f]{64})\s+(node-v[0-9.]+-win-$arch\.zip)$") { [pscustomobject]@{ Hash = $Matches[1]; Name = $Matches[2] } }
} | Select-Object -First 1
if (-not $entry) { Stop-WithMessage "nodejs.org lists no Node.js $line for win-$arch." }

$archive = Join-Path $work $entry.Name
try { Invoke-WebRequest -Uri "$base/$($entry.Name)" -OutFile $archive -UseBasicParsing }
catch { Stop-WithMessage 'The download stopped. Check the internet connection and start again.' }
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.Hash) {
    Stop-WithMessage 'The Node.js download was damaged. Start again to download it once more.'
}

Write-Host 'Unpacking...'
# tar.exe (Windows 10 1803 and later) unpacks in seconds; Expand-Archive is the slow fallback.
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
$unpacked = $false
if (Test-Path -LiteralPath $tar) {
    & $tar -xf $archive -C $work 2>$null
    $unpacked = $LASTEXITCODE -eq 0
}
if (-not $unpacked) {
    try { Expand-Archive -LiteralPath $archive -DestinationPath $work -Force; $unpacked = $true } catch { }
}
$folder = Join-Path $work ([IO.Path]::GetFileNameWithoutExtension($entry.Name))
if (-not $unpacked -or -not (Test-Path -LiteralPath (Join-Path $folder 'node.exe'))) { Stop-WithMessage 'Could not unpack Node.js.' }

try {
    $node = Join-Path $runtime 'node'
    if (Test-Path -LiteralPath $node) { Remove-Item -LiteralPath $node -Recurse -Force }
    Move-Item -LiteralPath $folder -Destination $node
    Remove-Item -LiteralPath $work -Recurse -Force
} catch { Stop-WithMessage "Could not set up Node.js in $runtime." }
Write-Host 'Node.js is ready.'
exit 0
