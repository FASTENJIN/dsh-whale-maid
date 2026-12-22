param([switch]$Restore)
$ErrorActionPreference = 'Stop'
$legacyDirectory = Join-Path $env:USERPROFILE '.dsh\profiles\desktop\node_modules\dsh-whale-widget'
$legacyManifest = Get-Content -LiteralPath (Join-Path $legacyDirectory 'package.json') -Raw | ConvertFrom-Json
if ($legacyManifest.name -ne 'dsh-whale-widget') { throw 'Unexpected plugin directory.' }
$legacyScript = Join-Path $legacyDirectory 'assets\whale-widget.js'
$backupDirectory = Join-Path $env:USERPROFILE '.dsh\profiles\desktop\.whale-maid-backups'
$legacyBackup = Join-Path $backupDirectory 'whale-widget-original-ui.js'
if ($Restore) {
  if (-not (Test-Path -LiteralPath $legacyBackup)) { throw 'Original UI backup not found.' }
  Copy-Item -LiteralPath $legacyBackup -Destination $legacyScript -Force
  Write-Output 'Original widget UI restored. Restart DSH to apply.'
  exit
}
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
$currentScript = Get-Content -LiteralPath $legacyScript -Raw
if (-not $currentScript.Contains('whale-maid: legacy UI replaced')) {
  if (Test-Path -LiteralPath $legacyBackup) { throw 'Backup already exists for a different original UI. Restore it first.' }
  Copy-Item -LiteralPath $legacyScript -Destination $legacyBackup
}
@'
// whale-maid: legacy UI replaced
// The dsh-whale-widget host still records model usage and serves its existing APIs.
// Restore the backed-up original script to bring back its UI and audio.
'@ | Set-Content -LiteralPath $legacyScript -Encoding utf8
Write-Output 'Original UI and audio bootstrap disabled; accounting backend retained. Restart DSH to apply.'
