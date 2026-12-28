// Release assets are hosted on GitHub. The SDK is part of the Bun workspace.
export const installs = [
  { id: "curl", name: "Linux x64", command: "curl -fsSL https://raw.githubusercontent.com/mibuchik/tavi-code/main/scripts/install.sh | bash" },
  { id: "powershell", name: "Windows x64", command: "Invoke-WebRequest https://raw.githubusercontent.com/mibuchik/tavi-code/main/scripts/install.ps1 -OutFile install.ps1; .\\install.ps1" },
  { id: "bun", name: "Source", command: "git clone https://github.com/mibuchik/tavi-code.git && cd tavi-code && bun install --frozen-lockfile && bun run --cwd packages/cli script/build.ts --single --skip-install --skip-web-ui" },
] as const

export const docsInstalls = installs.map(({ name, command }) => ({ label: name, code: command }))

export const sdkInstalls = [
  { id: "bun", command: "git clone https://github.com/mibuchik/tavi-code.git && cd tavi-code && bun install --frozen-lockfile" },
] as const

export const desktopInstall = { id: "git", command: "git clone https://github.com/mibuchik/tavi-desktop.git" }
