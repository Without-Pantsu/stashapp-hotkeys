$ErrorActionPreference = 'Stop'
$sourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$targetDir = Join-Path $env:USERPROFILE '.stash\plugins\stashapp-hotkeys'

New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
Copy-Item -Path (Join-Path $sourceDir 'stashapp-hotkeys.yml') -Destination $targetDir -Force
Copy-Item -Path (Join-Path $sourceDir 'stashapp-hotkeys.js') -Destination $targetDir -Force
Copy-Item -Path (Join-Path $sourceDir 'stashapp-hotkeys.css') -Destination $targetDir -Force

Write-Host ''
Write-Host 'StashApp Hotkeys was copied to:' -ForegroundColor Green
Write-Host $targetDir
Write-Host ''
Write-Host 'Next: Stash -> Settings -> Plugins -> Reload Plugins, then refresh the Stash page (Ctrl+F5).' -ForegroundColor Yellow
