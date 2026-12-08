# claude-statusbar

A two-line status line for [Claude Code](https://claude.com/claude-code). It needs only Node.

```
my-project  Context Window               5 Hour Limit                 Resets    Model: Opus 5.5
⎇ main      ███████████░░░░░░░░░  58%    ████████████████░░░░  81%    2h 14m    Effort: high
```

- **Left column:** the repository (or folder) name, then the git branch. The branch is green
  when everything is committed and in sync with its upstream, white with `*` when there are
  uncommitted changes, and `(no git)` outside a repository.
- **Context Window:** how full the conversation's context is.
- **5 Hour Limit:** how much of your 5-hour usage limit is used, and when it resets.
- **Model / Effort:** the current model and reasoning effort.

Bars are green, then amber at the "caution" level, then red at the "alert" level.

## Files

| File | What it is |
| :--- | :--- |
| `statusline.mjs` | The script. Claude Code passes it session JSON on stdin; it prints the two lines. |
| `statusline.json` | The color thresholds (percentages) for each bar. Optional: missing means 50/75. |

## Install

Copy `statusline.mjs` and `statusline.json` into a `.claude` folder, then point a
settings file at the script. `statusline.json` must sit beside the script.

**For one project** (`<project>/.claude/settings.json`):

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"${CLAUDE_PROJECT_DIR:-.}/.claude/statusline.mjs\""
  }
}
```

**For every project** (`~/.claude/settings.json`):

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"$HOME/.claude/statusline.mjs\""
  }
}
```

Then start `claude`. The status line stays blank until you accept the "trust this folder"
prompt. If it doesn't appear, restart Claude Code; `claude --debug` shows why a status line
command was skipped.

## Configure

Edit `statusline.json`. At `caution` a bar turns amber, at `alert` it turns red:

```json
{
  "contextWindow": { "caution": 50, "alert": 75 },
  "fiveHourLimit": { "caution": 50, "alert": 75 }
}
```

## Try it without Claude Code

```sh
echo '{"model":{"display_name":"Opus 5.5"},"context_window":{"used_percentage":58},"rate_limits":{"five_hour":{"used_percentage":81,"resets_at":"2030-01-01T00:00:00Z"}},"effort":{"level":"high"}}' | node statusline.mjs
```

## License

MIT. See `LICENSE`.
