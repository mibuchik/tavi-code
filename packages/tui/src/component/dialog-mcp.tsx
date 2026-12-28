import { createEffect, createMemo, createSignal, Match, Switch, untrack } from "solid-js"
import { serverIdentity, serverOwner } from "@aperfold/util/marketplace/review"
import { useData } from "../context/data"
import { useClient } from "../context/client"
import { pipe, sortBy } from "remeda"
import { DialogSelect } from "../ui/dialog-select"
import { useDialog } from "../ui/dialog"
import { useTheme } from "../context/theme"
import { TextAttributes } from "@opentui/core"
import type { McpServer } from "@aperfold/client"
import { useToast } from "../ui/toast"
import { DialogErrorDetails } from "./dialog-error-details"
import { DialogIntegration } from "./dialog-integration"
import { DialogMarketplaceMcp } from "./dialog-marketplace-mcp"
import { useLocation } from "../context/location"

function statusError(status: McpServer["status"]) {
  if (status.status === "failed" || status.status === "needs_auth") return status.error
  return undefined
}

function Status(props: { status: McpServer["status"]; loading: boolean }) {
  if (props.loading || props.status.status === "pending") {
    return <>Connecting …</>
  }
  if (props.status.status === "connected") {
    return <span style={{ attributes: TextAttributes.BOLD }}>Connected ✓</span>
  }
  if (props.status.status === "failed") {
    return <>Failed !</>
  }
  if (props.status.status === "needs_auth") {
    return <>Sign in required →</>
  }
  return <>Disabled ○</>
}

export function DialogMcp(props: { initialServer?: string; details?: boolean } = {}) {
  const data = useData()
  const dialog = useDialog()
  const client = useClient()
  const location = useLocation()
  const toast = useToast()
  const theme = useTheme().surface("dialog")
  const current = () => location.ref ?? data.location.default()
  const servers = createMemo(() =>
    pipe(
      data.location.mcp.server.list(current()) ?? [],
      sortBy((server) => server.name),
    ),
  )
  const initial = props.initialServer ? servers().find((server) => server.name === props.initialServer) : undefined
  const [focused, setFocused] = createSignal<string | undefined>(props.initialServer)
  const [detail, setDetail] = createSignal<McpServer | undefined>(
    props.details && initial?.status.status === "failed" ? initial : undefined,
  )
  const [loading, setLoading] = createSignal<ReadonlySet<string>>(new Set())
  const [approval, setApproval] = createSignal<{
    name: string
    status: McpServer["status"]["status"]
    directory: string
  }>()
  const review = (server: McpServer) =>
    setApproval({ name: server.name, status: server.status.status, directory: current().directory })
  function back() {
    setDetail(undefined)
    setApproval(undefined)
    dialog.setSize("medium")
  }

  const statusColor = (status: McpServer["status"]) => {
    if (status.status === "connected") return theme.text.feedback.success.base
    if (status.status === "failed") return theme.text.feedback.error.base
    if (status.status === "needs_auth") return theme.text.feedback.warning.base
    return theme.text.muted
  }

  createEffect(() => {
    if (focused()) return
    const first = servers()[0]
    if (first) setFocused(first.name)
  })

  const options = createMemo(() => {
    const loadingMcp = loading()
    return servers().map((server) => {
      const pending = loadingMcp.has(server.name) || server.status.status === "pending"
      const plugin = serverIdentity(server.name)
      return {
        value: server.name,
        title: plugin?.name ?? server.name,
        description: plugin?.id,
        searchText: server.name,
        footer: <Status status={server.status} loading={pending} />,
        footerColor: pending ? theme.text.muted : statusColor(server.status),
      }
    })
  })

  const focusedServer = createMemo(() => servers().find((server) => server.name === focused()))

  const toggleTitle = createMemo(() => {
    const status = focusedServer()?.status.status
    if (status === "connected") return "disconnect"
    if (status === "failed") return "retry"
    if (status === "needs_auth") return "sign in"
    return "connect"
  })

  const focusedError = createMemo(() => {
    const server = focusedServer()
    // Enter starts sign-in for auth-gated integrations instead of showing the auth reason
    if (server?.status.status === "needs_auth" && server.integrationID) return undefined
    return server ? statusError(server.status) : undefined
  })

  const select = (name: string | undefined, approved = false) => {
    const server = servers().find((entry) => entry.name === name)
    if (!server) return
    if (server.status.status === "needs_auth" && server.integrationID) {
      if (!approved && serverOwner(server.name)) return review(server)
      dialog.replace(() => (
        <DialogIntegration
          integrationID={server.integrationID}
          autoConnect
          onConnected={() => dialog.replace(() => <DialogMcp initialServer={server.name} />)}
        />
      ))
      return
    }
    if (!statusError(server.status)) return
    setDetail(server)
  }

  // Auth-gated servers enter the integration flow; other inactive states retry the connection.
  // The mcp.status.changed event refreshes the list, so no manual sync is needed.
  const toggle = (name: string, approved = false) => {
    if (loading().has(name)) return
    const server = servers().find((entry) => entry.name === name)
    if (!server || server.status.status === "pending") return
    if (!approved && server.status.status !== "connected" && serverOwner(name)) return review(server)
    if (server.status.status === "needs_auth" && server.integrationID) {
      select(name, approved)
      return
    }
    setLoading((prev) => new Set(prev).add(name))
    const target = current()
    const input = { server: name, location: { directory: target.directory } }
    const call =
      server.status.status === "connected"
        ? client.api.experimental.mcp.disconnect(input)
        : client.api.experimental.mcp.connect(input)
    void call.catch(toast.error).finally(() =>
      setLoading((prev) => {
        const next = new Set(prev)
        next.delete(name)
        return next
      }),
    )
  }

  return (
    <box>
      <Switch
        fallback={
          <DialogSelect
            title="MCP servers"
            searchInTitle
            titlePlaceholder="Search MCP servers"
            options={options()}
            preserveSelection
            focusTarget={untrack(focused)}
            onMove={(option) => setFocused(option.value as string)}
            onSelect={(option) => select(option.value as string)}
            actions={[
              {
                title: toggleTitle(),
                command: "dialog.mcp.toggle",
                onTrigger: (option) => {
                  setFocused(option.value as string)
                  toggle(option.value as string)
                },
              },
            ]}
            footerHints={focusedError() ? [{ title: "view error", label: "enter", group: "primary" }] : []}
          />
        }
      >
        <Match when={approval()} keyed>
          {(request) => (
            <DialogMarketplaceMcp
              name={request.name}
              directory={request.directory}
              local={!current().workspaceID}
              signIn={request.status === "needs_auth"}
              back={back}
              approve={() => {
                const server = servers().find((entry) => entry.name === request.name)
                back()
                if (current().directory !== request.directory || current().workspaceID) return
                if (server?.status.status === request.status) toggle(server.name, true)
              }}
            />
          )}
        </Match>
        <Match when={detail()}>
          {(server) => (
            <DialogErrorDetails
              title={`MCP server: ${server().name}`}
              error={statusError(server().status) ?? "Unknown MCP connection error"}
              context={`Status: ${server().status.status}\nConfiguration: mcp.servers.${server().name}${
                server().integrationID ? `\nIntegration: ${server().integrationID}` : ""
              }`}
              onBack={back}
            />
          )}
        </Match>
      </Switch>
    </box>
  )
}
