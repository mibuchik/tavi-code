import { useTerminalDimensions } from "@opentui/solid"
import {
  available,
  displayName,
  hostedApps,
  line,
  listPlugins,
  marketplace,
  readPlugin,
  review,
  serverID,
  summary,
  supportedServers,
  vendors,
  type Inventory,
  type PluginBundle,
  type PluginFile,
  type PluginListing,
  type PluginSource,
  type PluginVendor,
} from "@aperfold/util/marketplace"
import path from "node:path"
import { batch, createSignal, onCleanup, onMount, Show } from "solid-js"
import { DialogMcp } from "../../component/dialog-mcp"
import { Spinner } from "../../component/spinner"
import { Keymap } from "../../context/keymap"
import { useLocation } from "../../context/location"
import { useTuiPaths, useTuiTerminalEnvironment } from "../../context/runtime"
import { useTheme } from "../../context/theme"
import { DialogHeader, DialogLayout, dialogWidth, useDialog } from "../../ui/dialog"
import { DialogPrompt } from "../../ui/dialog-prompt"
import { DialogSelect, type DialogSelectOption } from "../../ui/dialog-select"
import { useToast } from "../../ui/toast"
import { errorMessage } from "../../util/error"
import { Locale } from "../../util/locale"
import { stringWidth } from "../../util/string-width"
import { MarketplacePanel } from "./marketplace-panel"

type Operation = "install" | "replace" | "enable" | "disable" | "remove"
type Selection = { query?: string; focus?: string }
type Page =
  | ({ type: "library" } & Selection)
  | ({ type: "catalog"; vendor: PluginVendor; items: PluginListing[] } & Selection)
  | ({ type: "files"; bundle: PluginBundle } & Selection)
  | { type: "local"; directory?: string }
  | { type: "preview"; bundle: PluginBundle }
  | { type: "manage"; bundle: PluginBundle }
  | { type: "confirm"; bundle: PluginBundle; operation: Operation }
  | { type: "file"; file: PluginFile; offset: number }
  | { type: "error"; message: string }

const explanation: Record<Operation, string> = {
  install: "Save this snapshot in your Tavi Code settings. It will be disabled until you enable it.",
  replace: "Replace the current snapshot and disable it. Connected plugin servers will disconnect.",
  enable: "Make these instructions available in all local projects. Each MCP server still requires manual connection.",
  disable: "Stop using these instructions and disconnect this plugin’s MCP servers in all local projects.",
  remove: "Delete only the managed snapshot. Your original directory, settings and credentials stay intact.",
}

export function MarketplaceDialog() {
  const dialog = useDialog()
  const paths = useTuiPaths()
  const location = useLocation()
  const terminal = useTuiTerminalEnvironment()
  dialog.setSize("large")
  dialog.setCentered(true)
  if (
    !paths.config ||
    terminal.localServer === false ||
    location.ref?.workspaceID ||
    process.env.XALL_DISABLE_MARKETPLACE === "1"
  ) {
    return (
      <MarketplacePanel
        title="Plugin marketplace"
        back={dialog.clear}
        sections={[
          {
            label: "Local Tavi Code only",
            lines: [
              "Open a local Tavi Code session with the marketplace enabled, or use tavi marketplace on the server.",
            ],
          },
        ]}
      />
    )
  }
  return <Library config={paths.config} directory={location.ref?.directory ?? paths.cwd} home={paths.home} />
}

function Library(props: { config: string; directory: string; home: string }) {
  const dialog = useDialog()
  const toast = useToast()
  const dimensions = useTerminalDimensions()
  const theme = useTheme().surface("dialog")
  const store = marketplace(props.config)
  const [inventory, setInventory] = createSignal<Inventory>({ items: [], invalid: [] })
  const [page, setPage] = createSignal<Page>({ type: "library" })
  const [busy, setBusy] = createSignal<string>()
  const history: Page[] = []
  let pending: AbortController | undefined
  let saving = false

  function push(next: Page) {
    history.push(page())
    setPage(next)
  }

  function back() {
    const previous = history.pop()
    if (previous) setPage(previous)
    else dialog.clear()
  }

  function cancel() {
    if (saving) return
    pending?.abort()
    pending = undefined
    setBusy()
  }

  function load<T>(title: string, read: (signal: AbortSignal) => Promise<T>, apply: (value: T) => void, write = false) {
    if (pending) return
    const controller = new AbortController()
    pending = controller
    saving = write
    setBusy(title)
    void Promise.resolve()
      .then(() => read(controller.signal))
      .then((result) => {
        if (!controller.signal.aborted) apply(result)
      })
      .catch((error) => {
        if (!controller.signal.aborted) push({ type: "error", message: line(errorMessage(error)) })
      })
      .finally(() => {
        if (pending !== controller) return
        pending = undefined
        saving = false
        setBusy()
      })
  }

  onCleanup(() => pending?.abort())
  const refresh = () => load("Reading installed plugins", () => store.list(), setInventory)
  onMount(refresh)

  function browse(vendor: PluginVendor, refresh = false) {
    load(
      "Reading " + vendors[vendor],
      (signal) => listPlugins(vendor, "", { signal, refresh }),
      (items) => {
        if (refresh) setPage({ type: "catalog", vendor, items })
        else push({ type: "catalog", vendor, items })
      },
    )
  }

  function preview(source: PluginSource, refresh = false) {
    load(
      "Preparing preview",
      (signal) => readPlugin(source, { signal, refresh }),
      (bundle) => push({ type: "preview", bundle }),
    )
  }

  function save(bundle: PluginBundle, operation: Operation) {
    const current = inventory().items.find((item) => item.bundle.id === bundle.id)
    load(
      "Updating plugin library",
      async () => {
        if (operation === "remove") await store.remove(bundle.id, bundle.digest)
        else if (operation === "install" || operation === "replace")
          await store.install(bundle, bundle.digest, operation === "replace" ? current?.bundle.digest : undefined)
        else await store.setEnabled(bundle.id, operation === "enable", bundle.digest)
        return store.list()
      },
      (next) => {
        const saved = next.items.find((item) => item.bundle.id === bundle.id)
        history.length = 0
        batch(() => {
          setInventory(next)
          setPage({ type: "library", focus: bundle.id })
          if (saved) push({ type: "preview", bundle: saved.bundle })
        })
        const status = !saved
          ? "removed"
          : saved.enabled
            ? "enabled"
            : operation === "disable"
              ? "disabled"
              : "installed · disabled"
        toast.show({ variant: "success", message: `${bundle.id} · ${status}` })
      },
      true,
    )
  }

  function picker(view: Selection, title: string, options: DialogSelectOption<string>[], reload?: () => void) {
    return (
      <DialogSelect<string>
        title={title}
        options={options}
        placeholder={title === "Plugin marketplace" ? "Choose a source or find an installed plugin" : "Search"}
        onCancel={back}
        focusTarget={view.focus}
        onMove={(option) => (view.focus = option.value)}
        onFilter={(query) => (view.query = query)}
        ref={(ref) => {
          const focus = view.focus
          if (view.query) ref.setFilter(view.query)
          if (focus) ref.moveTo(focus)
        }}
        actions={
          reload
            ? [
                {
                  command: "dialog.marketplace.refresh",
                  bind: "ctrl+r",
                  title: "refresh",
                  selection: "none",
                  onTrigger: reload,
                },
              ]
            : []
        }
        footerHints={[{ title: "open", label: "enter", group: "primary", side: "right" }]}
      />
    )
  }

  function render(view: Page) {
    switch (view.type) {
      case "library": {
        const options: DialogSelectOption<string>[] = [
          {
            title: vendors.openai,
            value: "openai",
            description: "openai/plugins",
            detail: hostedApps,
            footer: "browse",
            onSelect: () => browse("openai"),
          },
          {
            title: vendors.claude,
            value: "claude",
            description: "anthropics/claude-plugins-official",
            detail: "Review supported commands, agent prompts, skills and MCP servers.",
            footer: "browse",
            onSelect: () => browse("claude"),
          },
          {
            title: "Local directory",
            value: "local",
            description: "Codex or Claude Code",
            detail: "Select a plugin folder. The original remains untouched.",
            footer: "import",
            onSelect: () => push({ type: "local" }),
          },
        ]
        for (const { bundle, enabled } of inventory().items) {
          options.push({
            title: displayName(bundle),
            description: bundle.id,
            category: "Installed",
            value: bundle.id,
            searchText: `${bundle.id} ${bundle.description}`,
            detail: summary(bundle),
            footer: enabled ? "enabled" : "disabled",
            footerColor: enabled ? theme.text.feedback.success.base : theme.text.muted,
            onSelect: () => push({ type: "preview", bundle }),
          })
        }
        for (const id of inventory().invalid) {
          options.push({
            title: id,
            category: "Ignored",
            value: id,
            footer: "invalid",
            footerColor: theme.text.feedback.warning.base,
            onSelect: () =>
              push({
                type: "error",
                message: `Invalid or edited snapshot for ${id}. Check ${store.directory}. No files were changed.`,
              }),
          })
        }
        return picker(view, "Plugin marketplace", options, refresh)
      }
      case "catalog": {
        const width = Math.min(dimensions().width - 2, dialogWidth("large"))
        const options = view.items.map((item): DialogSelectOption<string> => {
          const installed = inventory().items.find((entry) => entry.bundle.id === item.id)
          const footer = installed ? "installed" : item.unavailable ? "unavailable" :
            width >= 48 ? Locale.truncateWidth(line(item.category), 16) : ""
          const room = Math.max(5, width - 11 - stringWidth(footer))
          const title = Locale.truncateWidth(displayName(item), room)
          const author = line(item.author)
          const space = room - stringWidth(title) - 3
          return {
            title,
            truncateTitle: false,
            value: item.id,
            description: author && space >= 6 ? "· " + Locale.truncateWidth(author, space) : undefined,
            detail: Locale.truncate(
              item.unavailable || item.description || item.source,
              Math.max(20, Math.min(150, dimensions().width * 2 - 30)),
            ),
            searchText: [item.id, displayName(item), item.author, item.category, item.description].join(" "),
            footer,
            footerColor: installed ? theme.text.feedback.success.base : theme.text.muted,
            onSelect: () => {
              if (item.unavailable) return push({ type: "error", message: line(item.unavailable) })
              preview({ vendor: item.vendor, name: item.name, revision: item.revision })
            },
          }
        })
        const status = view.items[0]?.revision === "" ? "read-only" : `${options.length} plugins`
        return picker(view, `${vendors[view.vendor]} · ${status}`, options, () => browse(view.vendor, true))
      }
      case "local":
        return (
          <DialogPrompt
            title="Preview local plugin"
            size="large"
            placeholder="Path to plugin directory"
            description={() => (
              <text fg={theme.text.muted}>Choose a folder with plugin.json, .codex-plugin or .claude-plugin.</text>
            )}
            value={view.directory}
            onCancel={back}
            onConfirm={(value) => {
              const directory = value.trim()
              if (!directory) return
              view.directory = directory
              preview({
                directory: directory.startsWith("~/")
                  ? path.join(props.home, directory.slice(2))
                  : path.resolve(props.directory, directory),
              })
            }}
          />
        )
      case "preview": {
        const { bundle } = view
        const installed = inventory().items.find((entry) => entry.bundle.id === bundle.id)
        const current = installed?.bundle.digest === bundle.digest
        const operation = installed ? "replace" : "install"
        const status = current ? (installed.enabled ? "Enabled" : "Disabled") : "Preview"
        const sections = review(bundle)
        return (
          <MarketplacePanel
            title={`${status} · ${bundle.id}`}
            sections={sections}
            back={back}
            actions={[
              ...(bundle.files.length
                ? [{ title: "files", key: "f", run: () => push({ type: "files", bundle }) }]
                : []),
              ...(current
                ? [{ title: "manage", key: "return", run: () => push({ type: "manage", bundle }) }]
                : available(bundle)
                  ? [{ title: operation, key: "return", run: () => push({ type: "confirm", bundle, operation }) }]
                  : []),
            ]}
          />
        )
      }
      case "manage": {
        const { bundle } = view
        const enabled = inventory().items.find((item) => item.bundle.id === bundle.id)?.enabled
        const firstServer = supportedServers(bundle)[0]
        const options: DialogSelectOption<string>[] = [
          {
            title: enabled ? "Disable plugin" : "Enable plugin",
            value: "toggle",
            onSelect: () => push({ type: "confirm", bundle, operation: enabled ? "disable" : "enable" }),
          },
        ]
        if (enabled && firstServer)
          options.push({
            title: "Manage MCP servers",
            value: "mcp",
            footer: "/mcps",
            onSelect: () => dialog.replace(() => <DialogMcp initialServer={serverID(bundle, firstServer)} />),
          })
        options.push(
          {
            title: bundle.id.startsWith("local-") ? "Review original directory" : "Review latest version",
            value: "update",
            onSelect: () =>
              preview(
                bundle.id.startsWith("local-")
                  ? { directory: bundle.source }
                  : { vendor: bundle.vendor, name: bundle.name },
                true,
              ),
          },
          {
            title: "Remove snapshot",
            value: "remove",
            onSelect: () => push({ type: "confirm", bundle, operation: "remove" }),
          },
        )
        return <DialogSelect title={bundle.id} renderFilter={false} options={options} onCancel={back} />
      }
      case "confirm": {
        const { bundle, operation } = view
        return (
          <MarketplacePanel
            title={`${Locale.titlecase(operation)} ${bundle.id}?`}
            back={back}
            confirm
            sections={[
              { label: "Tavi Code", lines: [explanation[operation]], warning: true },
              ...(operation === "disable" || operation === "remove" ? review(bundle).slice(0, 1) : review(bundle)),
            ]}
            actions={[{ title: operation, key: "y", run: () => save(bundle, operation) }]}
          />
        )
      }
      case "files":
        return picker(
          view,
          "Review files",
          view.bundle.files.map((file) => ({
            title: file.path,
            value: file.path,
            footer: `${Math.ceil(Buffer.byteLength(file.content) / 1024)} KB`,
            onSelect: () => push({ type: "file", file, offset: 0 }),
          })),
        )
      case "file": {
        const size = 16_384
        const { file, offset } = view
        const pages = Math.ceil(file.content.length / size)
        return (
          <MarketplacePanel
            title={`${pages > 1 ? `${offset / size + 1}/${pages} · ` : ""}${file.path}`}
            sections={[{ label: "", lines: [file.content.slice(offset, offset + size)] }]}
            back={back}
            actions={[
              ...(offset
                ? [{ title: "prev", key: "left", run: () => setPage({ ...view, offset: offset - size }) }]
                : []),
              ...(offset + size < file.content.length
                ? [{ title: "next", key: "right", run: () => setPage({ ...view, offset: offset + size }) }]
                : []),
            ]}
          />
        )
      }
      case "error":
        return (
          <MarketplacePanel
            title="Plugin marketplace"
            back={back}
            sections={[{ label: "Could not finish", lines: [view.message], warning: true }]}
            actions={[{ title: "back", key: "return", run: back }]}
          />
        )
    }
  }

  return (
    <Show
      when={busy()}
      fallback={
        <Show when={page()} keyed>
          {render}
        </Show>
      }
    >
      {(title) => <Loading title={title()} cancel={cancel} />}
    </Show>
  )
}

function Loading(props: { title: string; cancel: () => void }) {
  Keymap.createLayer(() => ({
    mode: "modal",
    priority: 1,
    commands: [{ bind: "escape", title: "Cancel", group: "Marketplace", run: props.cancel }],
  }))
  return (
    <DialogLayout header={<DialogHeader title="Plugin marketplace" onClose={props.cancel} />}>
      <Spinner>{props.title}</Spinner>
    </DialogLayout>
  )
}
