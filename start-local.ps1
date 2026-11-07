$ErrorActionPreference = 'Stop'
$projectDirectory = $PSScriptRoot
$bundledNode = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (Test-Path -LiteralPath $bundledNode) { $nodeExecutable = $bundledNode }
elseif ($nodeCommand) { $nodeExecutable = $nodeCommand.Source }
else { throw 'Node.js 24 or newer is required. Install Node.js, then run this file again.' }
$env:PORT = if ($env:PORT) { $env:PORT } else { '4173' }
$env:HOST = '127.0.0.1'
if (Test-Path -LiteralPath (Join-Path $projectDirectory 'dist\index.html')) {
    $env:GROWZA_PUBLIC_DIR = Join-Path $projectDirectory 'dist'
} else {
    $env:GROWZA_PUBLIC_DIR = $projectDirectory
}
if (-not $env:GROWZA_DATA_DIR) { $env:GROWZA_DATA_DIR = Join-Path $projectDirectory '.local' }
Write-Host "Website: http://127.0.0.1:$($env:PORT)/"
Write-Host "Admin:   http://127.0.0.1:$($env:PORT)/admin"
Write-Host "Local administration key: $(Join-Path $env:GROWZA_DATA_DIR 'admin-token.txt')"
Write-Host 'Private local preview. Nothing is being published. Press Ctrl+C to stop.'
& $nodeExecutable (Join-Path $projectDirectory 'server\index.mjs')
