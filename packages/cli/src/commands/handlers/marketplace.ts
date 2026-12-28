import { Xall } from "@aperfold/client"
import { Service } from "@aperfold/client/effect/service"
import { Global } from "@aperfold/util/global"
import {
  available,
  displayName,
  hostedApps,
  line,
  listPlugins,
  marketplace,
  printable,
  readPlugin,
  review,
  serverID,
  serverTarget,
  summary,
  supportedServers,
  vendors,
  type PluginBundle,
  type PluginSource,
  type PluginVendor,
} from "@aperfold/util/marketplace"
import { Effect, Option } from "effect"
import { EOL } from "node:os"
import path from "node:path"
import { Runtime } from "../../framework/runtime"
import { waitForPlugins } from "../../services/plugin-startup"
import { ServerConnection } from "../../services/server-connection"
import { errorMessage } from "../../util/error"
import { Marketplace } from "../marketplace"

const commands = Marketplace.commands
const write = (value: string) => {
  process.stdout.write(printable(value).replaceAll("\n", EOL) + EOL)
}
const json = (value: unknown) => {
  process.stdout.write(JSON.stringify(value, null, 2) + EOL)
}
const request = <A>(run: (signal: AbortSignal) => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: (error) => new Error(line(errorMessage(error))) })
const showReview = (print: () => void) =>
  Effect.try({ try: print, catch: (error) => new Error(line(errorMessage(error))) })

function source(value: string, home: string): PluginSource {
  const match = /^(openai|claude)\/([a-z0-9][a-z0-9_-]{0,63})(?:@([a-f0-9]{40}))?$/.exec(value)
  if (match && (match[1] === "openai" || match[1] === "claude"))
    return { vendor: match[1], name: match[2], revision: match[3] }
  if (!value.trim() || /^(?:openai\/|claude\/|\w+:\/\/)/.test(value))
    throw new Error("Use openai/name, claude/name or a path to a local plugin directory.")
  return { directory: path.resolve(value.startsWith("~/") ? path.join(home, value.slice(2)) : value) }
}

export const search = Runtime.handler(
  commands.search,
  Effect.fn("cli.marketplace.search")(function* (input) {
    const selected: PluginVendor[] = input.source === "all" ? ["openai", "claude"] : [input.source]
    const results = yield* request((signal) =>
      Promise.allSettled(selected.map((vendor) => listPlugins(vendor, Option.getOrUndefined(input.query), { signal }))),
    )
    const items = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []))
    const errors = results.flatMap((result, index) =>
      result.status === "rejected" ? [vendors[selected[index]] + " · " + line(errorMessage(result.reason))] : [],
    )
    if (errors.length === selected.length) return yield* Effect.fail(new Error(errors.join("\n")))
    if (input.format === "json") return json({ items, errors })
    write(`Tavi Code · ${items.length} plugins · ${hostedApps}`)
    for (const message of errors) write(message)
    for (const item of items) {
      write(
        `${item.vendor}/${item.name}  ${displayName(item)}\n  ${item.unavailable || item.description || item.category}`,
      )
    }
    if (items.length) write("Review a plugin with tavi marketplace preview <source>.")
  }),
)

function display(bundle: PluginBundle, format: string, file?: string, enabled?: boolean) {
  if (file !== undefined) {
    const entry = bundle.files.find((candidate) => candidate.path === file)
    if (!entry) throw new Error("Choose a file listed in the plugin preview.")
    if (format === "json") return json(entry)
    return write(entry.content)
  }
  if (format === "json") {
    return json({ ...bundle, enabled, available: available(bundle), files: bundle.files.map((entry) => entry.path) })
  }
  const status = enabled === undefined ? "preview" : enabled ? "enabled" : "disabled"
  write(`${displayName(bundle)} · ${bundle.id} · ${status}`)
  for (const section of review(bundle)) write(`\n${section.label}\n${section.lines.join("\n")}`)
  if (bundle.files.length)
    write("\nFiles · inspect with --file <path>\n" + bundle.files.map((entry) => entry.path).join("\n"))
  if (!available(bundle)) return
  if (enabled === undefined) {
    const target = bundle.id.startsWith("local-") ? "<directory>" : `${bundle.vendor}/${bundle.name}@${bundle.revision}`
    write(`\nAfter review, save disabled with\ntavi marketplace install ${target} --approve ${bundle.digest}`)
  } else if (!enabled) {
    write(`\nEnable in Tavi Code with\ntavi marketplace enable ${bundle.id} --approve ${bundle.digest}`)
  } else {
    for (const server of supportedServers(bundle)) {
      write(
        `\nTo connect in this directory\ntavi marketplace connect ${bundle.id} ${server.name} --approve ${bundle.digest}`,
      )
    }
  }
}

export const preview = Runtime.handler(
  commands.preview,
  Effect.fn("cli.marketplace.preview")(function* (input) {
    const global = yield* Global.Service
    const bundle = yield* request((signal) => readPlugin(source(input.source, global.home), { signal }))
    yield* showReview(() => display(bundle, input.format, Option.getOrUndefined(input.file)))
  }),
)

export const install = Runtime.handler(
  commands.install,
  Effect.fn("cli.marketplace.install")(function* (input) {
    const global = yield* Global.Service
    const bundle = yield* request((signal) => readPlugin(source(input.source, global.home), { signal }))
    const item = yield* request(() =>
      marketplace(global.config).install(bundle, input.approve, Option.getOrUndefined(input.replace)),
    )
    write(
      `${bundle.id} · installed · ${item.enabled ? "enabled" : "disabled"}\nReview with tavi marketplace show ${bundle.id}`,
    )
  }),
)

export const list = Runtime.handler(
  commands.list,
  Effect.fn("cli.marketplace.list")(function* (input) {
    const global = yield* Global.Service
    const inventory = yield* request(() => marketplace(global.config).list())
    const items = inventory.items.map(({ bundle, enabled }) => ({
      id: bundle.id,
      name: bundle.displayName,
      enabled,
      version: bundle.version,
      digest: bundle.digest,
      summary: summary(bundle),
    }))
    if (input.format === "json") return json({ items, invalid: inventory.invalid })
    if (!items.length) write("No installed marketplace plugins. Try tavi marketplace search.")
    for (const item of items) write(`${item.id}  ${item.enabled ? "enabled" : "disabled"}  ${item.summary}`)
    for (const id of inventory.invalid) write(`${id}  ignored · invalid or edited snapshot`)
  }),
)

export const show = Runtime.handler(
  commands.show,
  Effect.fn("cli.marketplace.show")(function* (input) {
    const global = yield* Global.Service
    const item = yield* request(() => marketplace(global.config).get(input.id))
    yield* showReview(() => display(item.bundle, input.format, Option.getOrUndefined(input.file), item.enabled))
  }),
)

export const enable = Runtime.handler(
  commands.enable,
  Effect.fn("cli.marketplace.enable")(function* (input) {
    const global = yield* Global.Service
    const item = yield* request(() => marketplace(global.config).setEnabled(input.id, true, input.approve))
    write(`${input.id} · enabled. MCP connections remain manual.`)
    display(item.bundle, "default", undefined, item.enabled)
  }),
)

export const disable = Runtime.handler(
  commands.disable,
  Effect.fn("cli.marketplace.disable")(function* (input) {
    const store = marketplace((yield* Global.Service).config)
    const current = yield* request(() => store.get(input.id))
    yield* request(() => store.setEnabled(input.id, false, current.bundle.digest))
    write(`${input.id} · disabled`)
  }),
)

export const remove = Runtime.handler(
  commands.remove,
  Effect.fn("cli.marketplace.remove")(function* (input) {
    const store = marketplace((yield* Global.Service).config)
    const current = yield* request(() => store.get(input.id))
    yield* request(() => store.remove(input.id, current.bundle.digest))
    write(`${input.id} · removed from Tavi Code. Source files and settings are unchanged.`)
  }),
)

const connection = Effect.fn("cli.marketplace.connection")(function* (input: {
  id: string
  server: string
  approve?: string
}) {
  const global = yield* Global.Service
  const current = yield* request(() => marketplace(global.config).get(input.id))
  const selected = supportedServers(current.bundle).find((server) => server.name === input.server)
  if (!current.enabled || !selected || process.env.XALL_DISABLE_MARKETPLACE === "1")
    return yield* Effect.fail(new Error("Select a compatible MCP server from an enabled plugin."))
  const connect = input.approve !== undefined
  if (connect && current.bundle.digest !== input.approve)
    return yield* Effect.fail(new Error("Review the installed snapshot with tavi marketplace show before connecting."))
  const server = serverID(current.bundle, selected)
  const { endpoint, service } = yield* ServerConnection.resolve()
  if (!service) return yield* Effect.fail(new Error("Use /mcps in a local Tavi Code session."))
  const client = Xall.make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) })
  const location = { directory: process.cwd() }
  yield* waitForPlugins(client, location.directory)
  const status = () =>
    request(
      async (signal) =>
        (await client.mcp.list({ location }, { signal })).data.find((entry) => entry.name === server)?.status,
    )
  if (!(yield* status())) return yield* Effect.fail(new Error("MCP server unavailable. Check tavi mcp list."))
  if (connect) {
    const latest = yield* request(() => marketplace(global.config).get(input.id))
    if (!latest.enabled || latest.bundle.digest !== input.approve)
      return yield* Effect.fail(new Error("Plugin changed. Review the installed snapshot again before connecting."))
    write(`Connecting ${server} · ${serverTarget(selected)}`)
  }
  const method = connect ? client.experimental.mcp.connect : client.experimental.mcp.disconnect
  yield* request((signal) => method({ location, server }, { signal }))
  const result = yield* status()
  if (!result || result.status === "failed")
    return yield* Effect.fail(new Error("Connection failed. Check tavi mcp list for details."))
  write(`${server} · ${result.status}`)
  if (result.status === "needs_auth") write(`Sign in with tavi mcp auth ${server}`)
})

export const connect = Runtime.handler(commands.connect, (input) => connection(input))
export const disconnect = Runtime.handler(commands.disconnect, (input) => connection(input))
