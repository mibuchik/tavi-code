# Tavi Code for Visual Studio Code

Install [Tavi Code](https://github.com/mibuchik/tavi-code#build-the-current-version) and make sure `tavi --help` works in a VS Code terminal.

## Shortcuts

| Action | macOS | Linux and Windows |
| --- | --- | --- |
| Open Tavi Code or focus the current session | Cmd+Esc | Ctrl+Esc |
| Start another session | Cmd+Shift+Esc | Ctrl+Shift+Esc |
| Insert a reference to a file or selection | Cmd+Option+K | Ctrl+Alt+K |

[Report an issue](https://github.com/mibuchik/tavi-code/issues).

## Development

1. `code sdks/vscode` - Open the `sdks/vscode` directory in VS Code. **Do not open from repo root.**
2. `bun install` - Run inside the `sdks/vscode` directory.
3. Press `F5` to start debugging - This launches a new VS Code window with the extension loaded.

#### Making Changes

`tsc` and `esbuild` watchers run automatically during debugging (visible in the Terminal tab). Changes to the extension are automatically rebuilt in the background.

To test your changes:

1. In the debug VS Code window, press `Cmd+Shift+P`
2. Search for `Developer: Reload Window`
3. Reload to see your changes without restarting the debug session
