import { line, marketplace, serverID, serverOwner, serverTarget, supportedServers } from "@aperfold/util/marketplace"
import { createSignal, onCleanup, onMount } from "solid-js"
import { useTuiPaths, useTuiTerminalEnvironment } from "../context/runtime"
import { MarketplacePanel } from "../feature-plugins/system/marketplace-panel"
import { useDialog } from "../ui/dialog"
import { errorMessage } from "../util/error"

export function DialogMarketplaceMcp(props: {
  name: string
  directory: string
  local: boolean
  signIn: boolean
  back: () => void
  approve: () => void
}) {
  const paths = useTuiPaths()
  const terminal = useTuiTerminalEnvironment()
  const dialog = useDialog()
  const [error, setError] = createSignal<string>()
  const [checking, setChecking] = createSignal(false)
  const [review, setReview] = createSignal<Awaited<ReturnType<typeof read>>>()
  let closed = false

  async function read() {
    const id = serverOwner(props.name)
    if (
      !id ||
      !paths.config ||
      !props.local ||
      terminal.localServer === false ||
      process.env.XALL_DISABLE_MARKETPLACE === "1"
    )
      throw new Error("Connect this server from its local Tavi Code session.")
    const { bundle, enabled } = await marketplace(paths.config).get(id)
    const server = supportedServers(bundle).find((item) => serverID(bundle, item) === props.name)
    if (!enabled || !server) throw new Error("This server is no longer enabled. Check /marketplace.")
    return { bundle, server }
  }

  const fail = (cause: unknown) => setError(line(errorMessage(cause)))
  onMount(() => {
    dialog.setSize("large")
    void read().then(setReview).catch(fail)
  })
  onCleanup(() => (closed = true))
  function approve() {
    if (checking() || error() || !review()) return
    setChecking(true)
    void read()
      .then(({ bundle }) => {
        if (closed) return
        if (bundle.digest !== review()?.bundle.digest)
          throw new Error("Plugin changed. Review it again in /marketplace.")
        props.approve()
      })
      .catch(fail)
  }

  const sections = () => {
    const item = review()
    if (error()) return [{ label: "Cannot connect", lines: [error()!], warning: true }]
    if (!item) return [{ label: "", lines: ["Reading installed snapshot…"] }]
    const { bundle, server } = item
    return [
      {
        label: server.type === "stdio" ? "Run this command" : "Contact this HTTPS endpoint",
        lines: [serverTarget(server)],
      },
      {
        label: "Before you continue",
        warning: true,
        lines: [
          server.type === "stdio"
            ? "This process runs as your user. It can read or modify local files and download packages."
            : "The server receives tool inputs, which may include project data. Sign-in may use a separate provider.",
          "Connect only if you trust this plugin and its server.",
        ],
      },
      { label: "Project", lines: [line(props.directory)] },
      { label: bundle.id, lines: [line(bundle.source), props.name] },
    ]
  }
  return (
    <MarketplacePanel
      title={props.signIn ? "Sign in to plugin MCP?" : "Connect plugin MCP?"}
      sections={sections()}
      confirm
      back={props.back}
      actions={
        review() && !error() && !checking()
          ? [{ title: props.signIn ? "sign in" : "connect", key: "y", run: approve }]
          : []
      }
    />
  )
}
