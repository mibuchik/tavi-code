<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/tavi-logo-lockup-dark.svg">
  <img src="assets/brand/tavi-logo-lockup-light.svg" alt="Tavi Code" width="440">
</picture>

# Tavi Code

**Tavi Code** is a local-first coding assistant from [Aperfold](https://aperfold.vercel.app). Open a repository in the interactive terminal workspace or use `tavi run` to give Tavi one task from a script.

[Releases](https://github.com/mibuchik/tavi-code/releases) · [Tavi API](https://github.com/mibuchik/tavi-api) · [Tavi Skills](https://github.com/mibuchik/tavi-skills) · [Tavi Desktop](https://github.com/mibuchik/tavi-desktop)

## Build the current version

Install Bun 1.4.4 and Git, then run the following commands.

```bash
git clone https://github.com/mibuchik/tavi-code.git
cd tavi-code
bun install --frozen-lockfile
bun run --cwd packages/cli script/build.ts --single --skip-install --skip-web-ui
```

The executable is in `packages/cli/dist/cli-<platform>-<arch>/bin/`. For example, on Linux x64, add it to your PATH for the current shell.

```bash
export PATH="$PWD/packages/cli/dist/cli-linux-x64/bin:$PATH"
tavi --help
```

On Windows x64, run `.\packages\cli\dist\cli-windows-x64\bin\tavi.exe --help` from PowerShell. To test the CLI directly from the checkout, run `bun run --cwd packages/cli src/index.ts --help`.

## Install a release

The installers below fetch the latest Linux x64 or Windows x64 archive from [GitHub Releases](https://github.com/mibuchik/tavi-code/releases) and verify its SHA-256 checksum. The commands in this guide target the 2.4.2 source tree and later. Archives through 2.4.1 contain `xall` or `xall.exe` and support the commands listed by that executable's `--help`. The installer can give a legacy executable the name `tavi` without upgrading its interface. Check `tavi --version` after installation. If the latest archive is still 2.4.1, build the source above to use the new commands.

```bash
# Linux x64, installs to ~/.local/bin by default
curl -fsSLO https://raw.githubusercontent.com/mibuchik/tavi-code/main/scripts/install.sh
bash install.sh
```

```powershell
# Windows x64, adds the installation directory to the user PATH
Invoke-WebRequest https://raw.githubusercontent.com/mibuchik/tavi-code/main/scripts/install.ps1 -OutFile install.ps1
.\install.ps1
```

## Start a session

```bash
tavi
tavi models
tavi --standalone run --effort high "Review the parser and suggest a regression test"
tavi stats
```

Use `/about` to check the installed version. Run `tavi debug paths` to locate your active configuration, logs and session database. A fresh installation reads `~/.config/tavi/tavi.json` and `~/.config/tavi/cli.json` by default. Project overrides can live in `tavi.json`, `tavi.jsonc` or `.tavi/`. Existing configuration files, data directories, environment variables and model IDs remain supported.

## Choose a model

[Tavi API](https://github.com/mibuchik/tavi-api) exposes three model aliases. After configuring the local gateway you can launch Tavi Code with a model selected.

| Model | Launch command |
| --- | --- |
| Thread 1 | `tavi-api launch tavi --model thread-1` |
| Dabl 1 | `tavi-api launch tavi --model dabl-1` |
| Fimno 1 | `tavi-api launch tavi --model fimno-1` |

For an existing provider, pass the exact ID from `tavi models` to `tavi run -m provider/model`. Interactive terminals show friendly names alongside the IDs. Piped output keeps one ID per line for scripts. With Ollama, Tavi reads local model capabilities and context limits from `/api/tags` and `/api/show`.

Choose an effort level with `--effort` (`ultra_low`, `low`, `advanced`, `high`, `mega`, `ultra`, `over_ultra`) or use `--mega-think` for deeper planning and review.

## Permissions and isolation

Permission prompts let you approve or decline tool requests. Approved commands and local plugin processes run with the operating system permissions of the account that launched Tavi Code. They can read accessible files outside the workspace and use the network according to host policy. A workspace selection or permission preset alone provides no OS sandbox. For untrusted projects, use a separate restricted account, container or VM with explicit file mounts and network limits.

## Terminal workspace

- The built-in Tavi Code theme uses Apricot Paper in light mode. Switch modes on the home screen or choose a different theme with `/themes`.
- Tavi Code adapts its wordmark, input hints and shortcuts to the available space. On a wide terminal, use the home shortcuts to switch sessions, models and themes or open the plugin marketplace. Use `/themes` and `/marketplace` at any width.
- The session timeline above the composer shows nearby turns and the current tool. Hover over a point to read the prompt, click to jump to it or open `/timeline` for the keyboard picker. Moving through the history leaves the draft in place.
- The context indicator shows remaining space and switches to a compact readout on narrow terminals. Long-running tools show their elapsed time and a count of other active calls.

## Plugin marketplace

Open `/marketplace` or press **Ctrl+O** in `/plugins`. Pick a public catalog, search by name or category, then open a plugin for review. **F** opens the imported text files. **Enter** opens the next action. Confirm the selected change with **Y**, or press **Esc** to go back.

The ChatGPT / Codex catalog uses [OpenAI’s public plugin repository](https://github.com/openai/plugins). Claude Code entries come from [Anthropic’s official marketplace](https://github.com/anthropics/claude-plugins-official), including listings from third-party publishers. Tavi Code imports compatible content. Hosted ChatGPT apps, account connections and vendor credentials stay in their original clients. Opening the local library does not contact either catalog.

Choose **Local directory** for a folder containing `plugin.json`, `.codex-plugin/plugin.json` or `.claude-plugin/plugin.json`. The same workflow is available from the CLI.

```bash
tavi marketplace search feature-dev --source claude
tavi marketplace preview claude/feature-dev
tavi marketplace preview claude/feature-dev --file commands/feature-dev.md
tavi marketplace preview openai/linear
tavi marketplace preview ./my-plugin
```

Review the source revision, plugin instructions, MCP targets and warnings. Set `reviewed_digest` to the full SHA-256 shown for the plugin you chose. The digest identifies the reviewed bytes. It does not establish publisher trust.

```bash
tavi marketplace install claude/feature-dev --approve "$reviewed_digest"
tavi marketplace list
tavi marketplace show claude-feature-dev
tavi marketplace enable claude-feature-dev --approve "$reviewed_digest"
```

Installation leaves a new snapshot disabled. Enabling it makes its approved content available across local Tavi Code projects.

- Use slash commands such as `/claude-feature-dev:feature-dev`. Agent files become text prompts in the current session, such as `/claude-feature-dev:agent:code-reviewer`. They inherit the current model and tool permissions.
- Choose a skill via `/skills` or `@plugin-id:skill`. Its included text references are available through `skill://`. Scripts, lifecycle hooks, shell expansion and permission overrides are excluded.
- Use `/mcps` to connect one server in the current directory. MCP servers start disconnected. Review the target and confirm with **Y**. A local stdio command runs as your user in the current directory and can download packages or modify files. Only basic environment variables are passed through. A remote server receives tool inputs and may require separate OAuth sign-in. Only connect to services you trust.
- Imported remote servers use public HTTPS endpoints on port 443. Tavi Code checks DNS answers and connects to a checked IP with the original TLS hostname. Redirects, private addresses, custom fetch transports and legacy SSE are unsupported.

With the local background service, use `tavi marketplace connect openai-linear linear --approve "$linear_digest"` after installing and enabling that plugin with its own reviewed digest. Check `tavi mcp list`, sign in if required, then use `tavi marketplace disconnect openai-linear linear` to disconnect. Standalone sessions have their own connections.

Open an installed plugin and choose **Manage** to review updates, disable it or remove it. In the CLI, supply `--replace` with the previous installed digest to approve a replacement, which starts disabled. Use `tavi marketplace disable ID` or `tavi marketplace remove ID` for cleanup. These operations manage only Tavi Code snapshots in the `marketplace` subdirectory of `tavi debug paths config`. They preserve the source folder, user settings and saved credentials.

If file watching is disabled, reload the location after making changes. Set `TAVI_DISABLE_MARKETPLACE=1` when starting a standalone session or local server to skip imported plugins. For existing native Tavi Code packages, continue to use `/plugins` and `tavi plugin`.

## License and attribution

Tavi Code is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). The original MIT notice for portions derived from opencode is preserved in [NOTICE.md](NOTICE.md). Model weights have separate licenses.

See [SECURITY.md](SECURITY.md) for private vulnerability reporting.
