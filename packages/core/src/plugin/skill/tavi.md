# Tavi Code

Local-first CLI and terminal UI built by Aperfold. Tavi is the coding assistant. It supports Thread 1 (`thread-1`), Dabl 1 (`dabl-1`), Fimno 1 (`fimno-1`) and configured OpenAI-compatible providers.

## Configuration Paths

- Global agent/provider config: `~/.config/tavi/tavi.json` (or `$XDG_CONFIG_HOME/tavi/tavi.json`)
- CLI/TUI UI settings & keybinds: `~/.config/tavi/cli.json`
- Project-local overrides: `tavi.json(c)` or `.tavi/tavi.json(c)`
- Custom commands / agents / skills:
  - `~/.config/tavi/commands/*.md` or `.tavi/commands/*.md`
  - `~/.config/tavi/agents/*.md` or `.tavi/agents/*.md`
  - `~/.config/tavi/skills/<name>/SKILL.md` or `.tavi/skills/<name>/SKILL.md`
- Use `tavi debug paths` to find the active config, database and logs, including existing installations.

## Common Commands

```sh
tavi                       # Launch interactive TUI in current directory
tavi run "..."             # Execute a non-interactive coding turn
tavi models                # List discovered & configured models
tavi mcp list              # Inspect configured MCP servers
tavi service status        # Inspect shared background service
```

Config changes reload automatically on save. Use `/reload` in the TUI to force a full refresh.
