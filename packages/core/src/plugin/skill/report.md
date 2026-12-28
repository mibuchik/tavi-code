<!--
  Built-in skill. Name and description are registered in code at
  packages/core/src/plugin/skill.ts.
-->

# Report a Tavi Code Issue

Collect standard diagnostics and clear reproduction steps when diagnosing a bug in Tavi Code.

## Standard Diagnostics

- `tavi` version: run `tavi --version`
- Operating system: run `uname -a`
- Terminal: inspect `$TERM`, `$TERM_PROGRAM`, `$COLORTERM`
- Shell: inspect `$SHELL`
- Active config: inspect `tavi.json`, `tavi.jsonc`, `.tavi/tavi.json`, `~/.config/tavi/tavi.json`, and `~/.config/tavi/cli.json`
- Local runtime: check Ollama availability (`curl -fsS http://127.0.0.1:11434/api/tags`) and logs under `~/.local/share/tavi/log/`

Redact API keys, authorization headers, and sensitive tokens before sharing diagnostics.
