// Status line in the Sidekick style, two lines:
//   sidekick    Context Window               5 Hour Limit                 Resets    Model: Opus 5.5
//   ⎇ main      ███████████░░░░░░░░░  58%    ██████░░░░░░░░░░░░░░  31%    2h 14m    Effort: high
// Bar colors follow the caution/alert thresholds in statusline.json (defaults
// 50/75). Reads Claude Code session JSON on stdin. Needs only Node.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ESC = '\x1b['
const RESET = `${ESC}0m`
const BOLD = `${ESC}1m`
const DIM = `${ESC}2m`
const CYAN = `${ESC}1;36m`
const RED = `${ESC}31m`
const AMBER = `${ESC}33m`
const GREEN = `${ESC}32m`
const WHITE = `${ESC}97m`
const BAR = 20 // cells in each bar
const GAUGE = BAR + 5 + 4 // a bar, its percentage, and the gap after it
const RESETS = 10 // width of the Resets column

const readJson = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

const git = (dir, ...args) => {
  try {
    return execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return null
  }
}

// The whole-number part of a value, or null when it is not a number.
const int = (v) => {
  const n = Number.parseFloat(v)
  return Number.isFinite(n) ? Math.trunc(n) : null
}

// A threshold from statusline.json: a whole number, else the default.
const threshold = (v, fallback) => (Number.isInteger(v) && v >= 0 ? v : fallback)

const colorFor = (pct, warn, urgent) =>
  pct === null ? DIM : pct >= urgent ? RED : pct >= warn ? AMBER : GREEN

// The colored bar and its percentage (BAR + 5 wide).
const bar = (pct, warn, urgent) => {
  const filled = pct === null ? 0 : Math.min(BAR, Math.floor((pct * BAR) / 100))
  const color = colorFor(pct, warn, urgent)
  const label = pct === null ? '   —' : `${pct}%`.padStart(4)
  return `${color}${'█'.repeat(filled)}${RESET}${DIM}${'░'.repeat(BAR - filled)}${RESET} ${color}${label}${RESET}`
}

// Plain text padded with spaces to width (at least one space).
const pad = (text, width) => text + ' '.repeat(Math.max(1, width - [...text].length))

const input = readJson(readFileSync(0, 'utf8'))

const model = input.model?.display_name ?? 'Claude'
const ctx = int(input.context_window?.used_percentage)
const limit5h = int(input.rate_limits?.five_hour?.used_percentage)
const effort = input.effort?.level ?? ''

// Bar thresholds from statusline.json beside this script: at "caution" a bar
// turns yellow, at "alert" it turns red. Missing or unreadable means defaults.
const here = dirname(fileURLToPath(import.meta.url))
let config = {}
try {
  config = readJson(readFileSync(join(here, 'statusline.json'), 'utf8'))
} catch {}
const ctxWarn = threshold(config.contextWindow?.caution, 50)
const ctxUrgent = threshold(config.contextWindow?.alert, 75)
const limWarn = threshold(config.fiveHourLimit?.caution, 50)
const limUrgent = threshold(config.fiveHourLimit?.alert, 75)

// When the 5-hour window resets: resets_at may be epoch seconds or ISO text.
let resetsText = '—'
const rawReset = input.rate_limits?.five_hour?.resets_at
let resetEpoch = null
if (typeof rawReset === 'number' || /^\d+(\.\d+)?$/.test(String(rawReset ?? ''))) {
  resetEpoch = int(rawReset)
} else if (rawReset) {
  const ms = Date.parse(rawReset)
  if (!Number.isNaN(ms)) resetEpoch = Math.floor(ms / 1000)
}
if (resetEpoch !== null) {
  const left = Math.floor((resetEpoch - Date.now() / 1000 + 59) / 60)
  if (left <= 0) resetsText = 'now'
  else if (left >= 60) resetsText = `${Math.floor(left / 60)}h ${String(left % 60).padStart(2, '0')}m`
  else resetsText = `${left}m`
}

const effortText = effort ? `${DIM}Effort:${RESET} ${BOLD}${effort}${RESET}` : ''

// Repo column, two rows: repo name on line 1, branch on line 2 (* = uncommitted
// changes). The branch is green when caught up (no uncommitted changes, and
// nothing ahead of or behind its upstream as of the last fetch), white
// otherwise. Outside a repo: the folder name, then "(no git)".
const dir = input.workspace?.current_dir || input.cwd || process.cwd()
let name
let branchPlain
let branchText
const top = git(dir, 'rev-parse', '--show-toplevel')
if (top) {
  name = basename(top)
  let branch = git(dir, 'symbolic-ref', '--short', 'HEAD') ?? git(dir, 'rev-parse', '--short', 'HEAD') ?? ''
  let branchColor = GREEN // caught up
  if (git(dir, 'status', '--porcelain')) {
    branch += '*'
    branchColor = WHITE // uncommitted changes
  } else {
    const counts = git(dir, 'rev-list', '--left-right', '--count', 'HEAD...@{upstream}')
    if (counts !== null && counts.split(/\s+/).join(' ') !== '0 0') branchColor = WHITE // ahead or behind
  }
  branchPlain = `⎇ ${branch}`
  branchText = `${branchColor}${branchPlain}${RESET}`
} else {
  name = basename(dir)
  branchPlain = '(no git)'
  branchText = `${DIM}${branchPlain}${RESET}`
}
const repoW = Math.max(12, Math.max([...name].length, [...branchPlain].length) + 4)
const nameGap = ' '.repeat(repoW - [...name].length)
const branchGap = ' '.repeat(repoW - [...branchPlain].length)

// Line 1: repo name, the labels and the model. Line 2: branch, the bars, the
// reset time and the effort.
const line1 =
  `${CYAN}${name}${RESET}${nameGap}` +
  `${BOLD}${pad('Context Window', GAUGE)}${pad('5 Hour Limit', GAUGE)}${pad('Resets', RESETS)}${RESET}` +
  `${DIM}Model:${RESET} ${CYAN}${model}${RESET}`
const line2 =
  `${branchText}${branchGap}` +
  `${bar(ctx, ctxWarn, ctxUrgent)}    ${bar(limit5h, limWarn, limUrgent)}    ` +
  `${DIM}${pad(resetsText, RESETS)}${RESET}${effortText}`

process.stdout.write(`${line1}\n${line2}\n`)
