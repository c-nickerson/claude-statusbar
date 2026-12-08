# Installs the claude-statusbar status line for Claude Code. Needs Node.
#
#   For all your projects:
#     irm https://raw.githubusercontent.com/c-nickerson/claude-statusbar/main/install.ps1 | iex
#   For one project:
#     & ([scriptblock]::Create((irm https://raw.githubusercontent.com/c-nickerson/claude-statusbar/main/install.ps1))) -Project C:\path\to\project
#
# Puts statusline.mjs (and statusline.json, unless there is one already) in the
# .claude folder, then sets "statusLine" in that folder's settings.json. Other
# settings are kept; the previous settings.json is saved as settings.json.bak.
# Run from a clone, it copies the clone's files instead of downloading them.
param([string]$Project)

$repoRaw = 'https://raw.githubusercontent.com/c-nickerson/claude-statusbar/main'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node is not installed (https://nodejs.org). The status line needs it.'
}

# Where the files go, and the command Claude Code runs.
if ($Project) {
  $claudeDir = Join-Path (Resolve-Path $Project -ErrorAction Stop).Path '.claude'
  $statusCommand = 'node "${CLAUDE_PROJECT_DIR:-.}/.claude/statusline.mjs"'
} else {
  $claudeDir = Join-Path $HOME '.claude'
  $statusCommand = 'node "' + ((Join-Path $claudeDir 'statusline.mjs') -replace '\\', '/') + '"'
}
New-Item -ItemType Directory -Force $claudeDir -ErrorAction Stop | Out-Null

# Copy or download the files. An existing statusline.json holds your own
# thresholds, so it is left alone.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
foreach ($name in 'statusline.mjs', 'statusline.json') {
  $dest = Join-Path $claudeDir $name
  if ($name -eq 'statusline.json' -and (Test-Path $dest)) {
    Write-Host "Kept your $dest"
    continue
  }
  $local = if ($PSScriptRoot) { Join-Path $PSScriptRoot $name } else { $null }
  if ($local -and (Test-Path $local)) {
    Copy-Item $local $dest -Force -ErrorAction Stop
  } else {
    Invoke-WebRequest -UseBasicParsing "$repoRaw/$name" -OutFile $dest -ErrorAction Stop
  }
  Write-Host "Wrote $dest"
}

# Set statusLine in settings.json with Node, which keeps the file's other
# settings and its formatting. (No double quotes in the script: Windows
# PowerShell 5.1 mangles them in arguments to programs.)
$settingsJs = @'
const fs = require('fs')
const p = process.env.STATUSBAR_SETTINGS
let s = {}
if (fs.existsSync(p)) {
  const text = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')
  if (text.trim()) s = JSON.parse(text)
  fs.copyFileSync(p, p + '.bak')
}
const next = { type: 'command', command: process.env.STATUSBAR_COMMAND }
if (s.statusLine && JSON.stringify(s.statusLine) !== JSON.stringify(next)) {
  console.log('Replaced your old statusLine; it is still in ' + p + '.bak')
}
s.statusLine = next
fs.writeFileSync(p, JSON.stringify(s, null, 2) + '\n')
'@
$env:STATUSBAR_SETTINGS = Join-Path $claudeDir 'settings.json'
$env:STATUSBAR_COMMAND = $statusCommand
node -e $settingsJs
$nodeExit = $LASTEXITCODE
$settingsPath = $env:STATUSBAR_SETTINGS
Remove-Item Env:STATUSBAR_SETTINGS, Env:STATUSBAR_COMMAND
if ($nodeExit -ne 0) {
  throw "Could not update $settingsPath. Is it valid JSON (no comments)?"
}
Write-Host "Set statusLine in $settingsPath"
Write-Host 'Done. Restart Claude Code to see the status line.'
