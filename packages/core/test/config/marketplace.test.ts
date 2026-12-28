import { expect } from "bun:test"
import { Command } from "@aperfold/core/command"
import { Config } from "@aperfold/core/config"
import { ConfigMarketplacePlugin } from "@aperfold/core/config/plugin/marketplace"
import { AppNodeBuilder } from "@aperfold/core/effect/app-node-builder"
import { AbsolutePath } from "@aperfold/core/schema"
import { Skill } from "@aperfold/core/skill"
import { State } from "@aperfold/core/state"
import type { MCPEditor } from "@aperfold/plugin/effect/mcp"
import { Directory } from "@aperfold/schema/config"
import type { Mcp } from "@aperfold/schema/mcp"
import { Session } from "@aperfold/schema/session"
import { SessionInbox } from "@aperfold/schema/session-inbox"
import { SessionMessage } from "@aperfold/schema/session-message"
import { LayerNode } from "@aperfold/util/effect/layer-node"
import { Global } from "@aperfold/util/global"
import { marketplace, readPlugin, serverID } from "@aperfold/util/marketplace"
import { DateTime, Effect, type Types } from "effect"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { tempGlobalLayer } from "../fixture/global"
import { tmpdirScoped } from "../fixture/tmpdir"
import { testEffect } from "../lib/effect"
import { waitUntil } from "../lib/eventually"
import { host } from "../plugin/host"

const it = testEffect(
  AppNodeBuilder.build(LayerNode.group([Skill.node, Command.node]), [Global.node.replace(tempGlobalLayer)]),
)

// Observe the actual registered configurations without ever starting a transport.
function serverConfigs() {
  type Server = Types.DeepMutable<Mcp.ServerConfig>
  return State.create<Map<string, Server>, MCPEditor>({
    initial: () => new Map(),
    editor: (map) => ({
      list: () => [...map.entries()],
      get: (name) => map.get(name),
      set: (name, config) => map.set(name, structuredClone(config) as Server),
      update: (name, update) => {
        const server = map.get(name)
        if (server) update(server)
      },
      remove: (name) => map.delete(name),
    }),
  })
}

it.live("hot-loads approved prompts and virtual skill references, leaving MCP offline until manually connected", () =>
  Effect.gen(function* () {
    const root = yield* tmpdirScoped()
    const config = yield* Config.Test
    const commands = yield* Command.Service
    const skills = yield* Skill.Service
    const global = path.join(root.path, "config")
    const project = path.join(root.path, "checkout", ".xall")
    const directory = path.join(root.path, "fixture")
    const store = marketplace(global)
    const bundle = yield* Effect.promise(async () => {
      for (const folder of ["commands", "agents", "skills/brief/references"]) {
        await mkdir(path.join(directory, folder), { recursive: true })
      }
      await writeFile(path.join(directory, "plugin.json"), JSON.stringify({ name: "fixture" }))
      await writeFile(
        path.join(directory, "mcp.json"),
        JSON.stringify({
          mcpServers: { stdio: { command: "fixture-mcp" }, remote: { url: "https://docs.example.com/mcp" } },
        }),
      )
      await writeFile(
        path.join(directory, "commands/check.md"),
        '---\ndescription: Review "quotes" now\nmodel: ignored\n---\nCheck $ARGUMENTS',
      )
      await writeFile(path.join(directory, "commands/limit.md"), "$ARGUMENTS".repeat(8192))
      await writeFile(path.join(directory, "agents/critic.md"), "Suggest changes")
      await writeFile(path.join(directory, "skills/brief/SKILL.md"), "Write a brief")
      await writeFile(path.join(directory, "skills/brief/references/style.md"), "Use verbs")
      const bundle = await readPlugin({ directory })
      await store.install(bundle, bundle.digest)
      // A project checkout can contain a structurally valid, enabled copy. It has no authority.
      const untrusted = marketplace(project)
      await untrusted.install(bundle, bundle.digest)
      await untrusted.setEnabled(bundle.id, true, bundle.digest)
      return bundle
    })
    const mcp = serverConfigs()
    const prompts: string[] = []
    const context = host({
      command: { transform: commands.transform, reload: commands.reload, list: () => Effect.die("unused") },
      mcp: { transform: mcp.transform, reload: mcp.reload, list: () => Effect.die("unused") },
      session: {
        prompt: (input) =>
          Effect.sync(() => {
            prompts.push(input.text)
            return SessionInbox.User.make({
              id: SessionMessage.ID.make("msg_test"),
              sessionID: input.sessionID,
              time: { created: DateTime.makeUnsafe(0) },
              type: "user",
              payload: { text: input.text },
              delivery: input.delivery ?? "steer",
            })
          }),
      },
    })
    const native = { type: "local" as const, command: ["native-mcp"], disabled: true }
    yield* mcp.transform((editor) => editor.set("docs", native))
    yield* config.setEntries(
      [global, project].map((directory) => new Directory({ type: "directory", path: AbsolutePath.make(directory) })),
    )
    yield* ConfigMarketplacePlugin.Plugin.effect(context).pipe(
      Effect.provideService(Global.Service, Global.make({ config: global })),
    )
    expect(yield* commands.list()).toEqual([])
    expect([...mcp.get()]).toEqual([["docs", native]])
    const notify = () =>
      config.emitChange({ type: "update", path: path.join(store.directory, bundle.id + ".xall-plugin.json") })
    yield* Effect.promise(() => store.setEnabled(bundle.id, true, bundle.digest))
    yield* notify()
    yield* waitUntil(commands.list().pipe(Effect.map((items) => items.length === 3)))
    const name = bundle.id + ":check"
    expect((yield* commands.get(name))?.description).toBe('Review "quotes" now')
    const invocation = {
      sessionID: Session.ID.make("ses_fixture"),
      prompt: { text: "!`not-a-command` $&" },
      delivery: "queue" as const,
    }
    yield* commands.execute({ name, invocation })
    yield* commands.execute({ name: bundle.id + ":agent:critic", invocation })
    const refused = yield* Effect.flip(
      commands.execute({
        name: bundle.id + ":limit",
        invocation: { ...invocation, prompt: { text: "long".repeat(80) } },
      }),
    )
    expect(refused.message).toContain("2 million characters")
    expect(prompts).toEqual(["Check !`not-a-command` $&", "Suggest changes\n\n!`not-a-command` $&"])
    const id = Skill.ID.make(bundle.id + ":brief")
    expect((yield* skills.get(id))?.path).toBe(`skill://${id}/SKILL.md`)
    expect((yield* skills.get(id))?.autoinvoke).toBe(false)
    expect((yield* skills.files(id))?.get("references/style.md")).toBe("Use verbs")
    expect(mcp.get().get(serverID(bundle, bundle.servers[0]))).toEqual({
      type: "local",
      command: ["fixture-mcp"],
      disabled: true,
    })
    expect(mcp.get().get(serverID(bundle, bundle.servers[1]))).toEqual({
      type: "remote",
      url: "https://docs.example.com/mcp",
      disabled: true,
      codemode: false,
    })
    yield* Effect.promise(() => store.setEnabled(bundle.id, false, bundle.digest))
    yield* notify()
    yield* waitUntil(commands.list().pipe(Effect.map((items) => items.length === 0)))
    expect(yield* skills.list()).toEqual([])
    expect([...mcp.get()]).toEqual([["docs", native]])
  }).pipe(Effect.provide(Config.testLayer())),
)
