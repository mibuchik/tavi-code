export * as ConfigMarketplacePlugin from "./marketplace.js"

import { define } from "@aperfold/plugin/effect/plugin"
import { Global } from "@aperfold/util/global"
import {
  componentID,
  directoryName,
  line,
  marketplace,
  serverID,
  supportedServers,
  type PluginBundle,
} from "@aperfold/util/marketplace"
import { Effect } from "effect"
import path from "node:path"
import { Config } from "../../config.js"
import { AbsolutePath } from "../../schema.js"
import { Skill } from "../../skill.js"
import { State } from "../../state.js"
import { ConfigEntryObserver } from "./entry-observer.js"

// Imported Markdown is data. Never route its frontmatter through the native config parser,
// or the body (even after inserting arguments) through shell template evaluation.
function description(value: string | undefined, fallback: string) {
  if (!value) return line(fallback)
  try {
    // The catalog emits JSON-quoted descriptions, including escaped quotes.
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed === "string") return line(parsed).slice(0, 300) || line(fallback)
  } catch {
    // Malformed metadata never affects execution or grants permissions.
  }
  return line(fallback)
}

function prompt(content: string, fallback: string) {
  const text = content.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n")
  const header = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/)
  return {
    description: description(header?.[1].match(/^description:[ \t]*(.+)$/m)?.[1], fallback),
    template: text.slice(header?.[0].length ?? 0).trim(),
  }
}

function expand(template: string, input: string) {
  const args = (input.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((item) => item.replace(/^['"]|['"]$/g, ""))
  const placeholder = /\$ARGUMENTS(?:\[(\d+)\])?|\$(\d+)\b/g
  if (!placeholder.test(template)) return [template, input.trim()].filter(Boolean).join("\n\n")
  // A short untrusted template can repeat a single argument many thousands of times.
  let remaining = 2 * 1024 * 1024 - template.length
  return template.replace(placeholder, (token, index, short) => {
    const value = token === "$ARGUMENTS" ? input : (args[Number(index ?? short)] ?? "")
    remaining += token.length - value.length
    if (remaining < 0) throw new Error("The plugin command expands to more than 2 million characters.")
    return value
  })
}

function components(bundle: PluginBundle) {
  const files = new Map(bundle.files.map((file) => [file.path, file.content]))
  const commands = (["command", "agent"] as const).flatMap((kind) =>
    bundle[`${kind}s`].map((name) => ({
      name: componentID(bundle, name, kind),
      ...prompt(files.get(`${kind}s/${name}.md`)!, `${bundle.displayName} · ${name}`),
    })),
  )
  const skills = bundle.skills.map((name) => {
    const id = componentID(bundle, name, "skill")
    const prefix = `skills/${name}/`
    const body = prompt(files.get(prefix + "SKILL.md")!, `${bundle.displayName} · ${name}`)
    return {
      info: Skill.Info.make({
        id: Skill.ID.make(id),
        name: Skill.Name.make(id),
        description: body.description,
        autoinvoke: false,
        path: AbsolutePath.make(Skill.uri(id, "SKILL.md")),
        content: body.template,
      }),
      files: Object.fromEntries(
        bundle.files
          .filter((file) => file.path.startsWith(prefix) && file.path !== prefix + "SKILL.md")
          .map((file) => [file.path.slice(prefix.length), file.content]),
      ),
    }
  })
  const servers = supportedServers(bundle).map((server) => ({
    name: serverID(bundle, server),
    // Registering a plugin must never spawn a process or make a connection. /mcps connects
    // only the selected server in the current location, using the normal MCP lifecycle.
    config:
      server.type === "stdio"
        ? { type: "local" as const, command: [server.command, ...server.args], disabled: true }
        : { type: "remote" as const, url: server.url, disabled: true, codemode: false },
  }))
  return { commands, skills, servers }
}

export const Plugin = define({
  id: "xall.config.marketplace",
  effect: Effect.fn(function* (ctx) {
    if (process.env.XALL_DISABLE_MARKETPLACE === "1" || ctx.location.workspaceID) return
    const config = yield* Config.Service
    const global = yield* Global.Service
    const skills = yield* Skill.Service
    const store = marketplace(global.config)
    const load = Effect.fn("ConfigMarketplacePlugin.load")(function* () {
      // Only the global directory can supply approved snapshots. A repository's project configuration
      // cannot install a plugin or opt a user into running third-party instructions.
      const entries = yield* config.entries()
      if (
        !entries.some((entry) => entry.type === "directory" && path.resolve(entry.path) === path.resolve(global.config))
      )
        return []
      const inventory = yield* Effect.tryPromise(() => store.list()).pipe(
        Effect.catch(() => Effect.logWarning("marketplace unavailable").pipe(Effect.as(undefined))),
      )
      if (!inventory) return []
      if (inventory.invalid.length)
        yield* Effect.logWarning("ignored invalid marketplace snapshots", { ids: inventory.invalid })
      return inventory.items.filter((item) => item.enabled).map((item) => components(item.bundle))
    })
    const loaded = yield* ConfigEntryObserver.observeSources({
      config,
      event: ctx.event,
      directories: [directoryName],
      load,
      reload: State.batch(Effect.all([ctx.command.reload(), skills.reload(), ctx.mcp.reload()], { discard: true })),
    })
    yield* ctx.command.transform((editor) => {
      for (const plugin of loaded.documents) {
        for (const command of plugin.commands) {
          editor.add({
            name: command.name,
            description: command.description,
            execute: (input) =>
              Effect.gen(function* () {
                const text = yield* Effect.try({
                  try: () => expand(command.template, input.prompt.text),
                  catch: (error) => error,
                })
                yield* ctx.session.prompt({
                  ...input.prompt,
                  sessionID: input.sessionID,
                  delivery: input.delivery,
                  text,
                })
              }),
          })
        }
      }
    })
    yield* skills.transform((editor) => {
      for (const plugin of loaded.documents) {
        for (const skill of plugin.skills) {
          if (!editor.get(skill.info.id)) editor.add(skill.info, skill.files)
        }
      }
    })
    yield* ctx.mcp.transform((editor) => {
      for (const plugin of loaded.documents) {
        for (const server of plugin.servers) {
          if (!editor.get(server.name)) editor.set(server.name, server.config)
        }
      }
    })
  }),
})
