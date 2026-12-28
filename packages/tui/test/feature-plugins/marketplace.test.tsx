/** @jsxImportSource @opentui/solid */
import { expect, test } from "bun:test"
import { InputRenderable, TextareaRenderable } from "@opentui/core"
import { testRender } from "@opentui/solid"
import { marketplace, readPlugin, serverID } from "@aperfold/util/marketplace"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { onMount } from "solid-js"
import { DialogMcp } from "../../src/component/dialog-mcp"
import { ConfigProvider } from "../../src/config"
import { ClientProvider } from "../../src/context/client"
import { DataProvider, useData } from "../../src/context/data"
import { Keymap } from "../../src/context/keymap"
import { LocationProvider } from "../../src/context/location"
import { RouteProvider } from "../../src/context/route"
import { TuiTerminalEnvironmentProvider } from "../../src/context/runtime"
import { ThemeProvider } from "../../src/context/theme"
import { MarketplaceDialog } from "../../src/feature-plugins/system/marketplace"
import { DialogProvider, useDialog } from "../../src/ui/dialog"
import { ToastProvider } from "../../src/ui/toast"
import { emptyThemeSource, tmpdir } from "../fixture/fixture"
import { createApi, createFetch, json, type FetchHandler } from "../fixture/tui-client"
import { TestTuiContexts } from "../fixture/tui-environment"
import { createTuiResolvedConfig } from "../fixture/tui-runtime"

function Launch(props: { mcp: boolean }) {
  const dialog = useDialog()
  const data = useData()
  onMount(() => {
    if (!props.mcp) return dialog.replace(() => <MarketplaceDialog />)
    void data.location.mcp.server.sync().then(() => dialog.replace(() => <DialogMcp />))
  })
  return null
}

async function renderLibrary(root: string, mode: "dark" | "light", localServer = true, mcp?: FetchHandler) {
  const config = path.join(root, "settings")
  const api = createApi(createFetch(mcp).fetch)
  const app = await testRender(
    () => (
      <TestTuiContexts directory={root} paths={{ config }}>
        <TuiTerminalEnvironmentProvider value={{ platform: "linux", localServer }}>
          <ConfigProvider config={createTuiResolvedConfig({ animations: false })}>
            <RouteProvider initialRoute={{ type: "home" }}>
              <ClientProvider api={api}>
                <DataProvider directory={root}>
                  <LocationProvider>
                    <Keymap.Provider>
                      <ThemeProvider mode={mode} source={emptyThemeSource}>
                        <ToastProvider>
                          <DialogProvider>
                            <Launch mcp={!!mcp} />
                          </DialogProvider>
                        </ToastProvider>
                      </ThemeProvider>
                    </Keymap.Provider>
                  </LocationProvider>
                </DataProvider>
              </ClientProvider>
            </RouteProvider>
          </ConfigProvider>
        </TuiTerminalEnvironmentProvider>
      </TestTuiContexts>
    ),
    { width: 92, height: 29, kittyKeyboard: true },
  )
  app.renderer.start()
  return { app, store: marketplace(config) }
}

test("keyboard review, cancellation, activation and removal stay in the private Tavi Code store", async () => {
  await using root = await tmpdir()
  const directory = path.join(root.path, "fixture")
  await mkdir(path.join(directory, ".claude-plugin"), { recursive: true })
  await mkdir(path.join(directory, "commands"))
  await writeFile(path.join(directory, ".claude-plugin/plugin.json"), JSON.stringify({ name: "demo" }))
  await writeFile(path.join(directory, "commands/check.md"), "Read $ARGUMENTS")
  const { app, store } = await renderLibrary(root.path, "dark")
  const see = (text: string) => app.waitForFrame((frame) => frame.includes(text))
  const input = app.mockInput
  const id = "local-claude-demo"
  try {
    await see("Local directory")
    await app.waitFor(() => app.renderer.currentFocusedEditor instanceof InputRenderable)
    expect(app.captureCharFrame()).toContain("ChatGPT / Codex")
    expect(app.captureCharFrame()).toContain("Claude Code")
    await input.typeText("local")
    await see("Local directory")
    input.pressEnter()
    await see("Preview local plugin")
    await app.waitFor(() => {
      const editor = app.renderer.currentFocusedEditor
      return editor instanceof TextareaRenderable && !(editor instanceof InputRenderable)
    })
    await input.typeText("./fixture")
    input.pressEnter()
    await see("Preview · " + id)
    expect((await store.list()).items).toHaveLength(0)
    input.pressKey("f")
    await see("commands/check.md")
    input.pressEnter()
    await see("Read $ARGUMENTS")
    input.pressEscape()
    await see("Review files")
    input.pressEscape()
    await see("Preview · " + id)
    input.pressEnter()
    await see("Install " + id + "?")
    input.pressEscape()
    await see("Preview · " + id)
    expect((await store.list()).items).toHaveLength(0)
    input.pressEnter()
    await see("Install " + id + "?")
    input.pressKey("y")
    await see("Disabled · " + id)
    expect((await store.get(id)).enabled).toBe(false)
    input.pressEnter()
    await see("Enable plugin")
    input.pressEnter()
    await see("Enable " + id + "?")
    input.pressKey("y")
    await see("Enabled · " + id)
    expect((await store.get(id)).enabled).toBe(true)
    input.pressEnter()
    await see("Disable plugin")
    input.pressArrow("down")
    input.pressArrow("down")
    input.pressEnter()
    await see("Remove " + id + "?")
    input.pressKey("y")
    await see("Local directory")
    expect((await store.list()).items).toHaveLength(0)
    expect(await Bun.file(path.join(directory, "commands/check.md")).text()).toBe("Read $ARGUMENTS")
  } finally {
    app.renderer.destroy()
  }
})

test("the light marketplace keeps its sources available without loading a catalog", async () => {
  await using root = await tmpdir()
  const { app } = await renderLibrary(root.path, "light")
  try {
    await app.waitForFrame((frame) => frame.includes("Local directory"))
    app.resize(52, 22)
    const frame = await app.waitForFrame((frame) => frame.includes("Claude Code") && frame.includes("ChatGPT / Codex"))
    expect(frame).toContain("Local directory")
  } finally {
    app.renderer.destroy()
  }
})

test("an explicit remote connection cannot modify this terminal’s plugin library", async () => {
  await using root = await tmpdir()
  const { app, store } = await renderLibrary(root.path, "dark", false)
  try {
    const frame = await app.waitForFrame((frame) => frame.includes("Local Tavi Code only"))
    expect(frame).not.toContain("Local directory")
    expect(await store.list()).toEqual({ items: [], invalid: [] })
  } finally {
    app.renderer.destroy()
  }
})

test.each(["stdio", "https"])("a %s MCP connection requires a second review of the exact target", async (transport) => {
  await using root = await tmpdir()
  const directory = path.join(root.path, "fixture")
  const declaration =
    transport === "stdio" ? { command: "fixture-mcp", args: ["--demo"] } : { url: "https://docs.example.com/mcp" }
  const target = transport === "stdio" ? '["fixture-mcp","--demo"]' : "https://docs.example.com/mcp"
  await mkdir(directory)
  await writeFile(path.join(directory, "plugin.json"), JSON.stringify({ name: "demo" }))
  await writeFile(path.join(directory, "mcp.json"), JSON.stringify({ mcpServers: { docs: declaration } }))
  const bundle = await readPlugin({ directory })
  const name = serverID(bundle, bundle.servers[0])
  const snapshots = marketplace(path.join(root.path, "settings"))
  await snapshots.install(bundle, bundle.digest)
  await snapshots.setEnabled(bundle.id, true, bundle.digest)
  let connects = 0
  const { app } = await renderLibrary(root.path, "dark", true, (url, request) => {
    const location = { directory: root.path, project: { id: "proj_test", directory: root.path, canonical: root.path } }
    if (url.pathname === "/api/location") return json(location)
    if (url.pathname === "/api/mcp") return json({ location, data: [{ name, status: { status: "disabled" } }] })
    if (url.pathname === `/api/experimental/mcp/${name}/connect` && request.method === "POST") {
      connects++
      return new Response(null, { status: 204 })
    }
  })
  const see = (text: string) => app.waitForFrame((frame) => frame.includes(text))
  const input = app.mockInput
  try {
    await see("Disabled")
    input.pressKey(" ")
    await see(target)
    input.pressEscape()
    await see("Disabled")
    expect(connects).toBe(0)
    input.pressKey(" ")
    await see(target)
    input.pressKey("y")
    await app.waitFor(() => connects === 1)
    await see("Disabled")
    input.pressKey(" ")
    await see(target)
    await snapshots.setEnabled(bundle.id, false, bundle.digest)
    input.pressKey("y")
    await see("no longer enabled")
    expect(connects).toBe(1)
  } finally {
    app.renderer.destroy()
  }
})
