import { expect, test } from "bun:test"
import { access, link, mkdir, readFile, symlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { marketplace, readPlugin, review, supportedServers } from "@aperfold/util/marketplace"
import { tmpdir } from "./fixture/tmpdir"

async function fixture(root: string) {
  const config = path.join(root, "config")
  const directory = path.join(root, "source")
  const store = marketplace(config)
  for (const folder of [".claude-plugin", "commands", "agents", "skills/brief/references", "hooks"]) {
    await mkdir(path.join(directory, folder), { recursive: true })
  }
  await mkdir(config)
  await writeFile(path.join(config, "xall.jsonc"), "// Owned by the user\n{}\n")
  await writeFile(path.join(directory, ".claude-plugin/plugin.json"), JSON.stringify({ name: "demo" }))
  await writeFile(
    path.join(directory, ".mcp.json"),
    JSON.stringify({
      mcpServers: {
        docs: { url: "https://docs.example.com/mcp", headers: { Authorization: "do-not-copy" } },
        local: { command: "fixture-mcp", args: ["--stdio"] },
        legacy: { type: "sse", url: "https://sse.example.com/events" },
        private: { url: "http://localhost:80/mcp" },
        inline: { command: "sh", args: ["-c", "noop"] },
      },
    }),
  )
  const command = path.join(directory, "commands/check.md")
  await writeFile(
    command,
    "---\nallowed-tools: Shell\ndescription: Check text\n---\nReview $ARGUMENTS !`not-a-command`",
  )
  await writeFile(path.join(directory, "agents/advisor.md"), "A second opinion")
  await writeFile(path.join(directory, "skills/brief/SKILL.md"), "Choose brief wording")
  await writeFile(path.join(directory, "skills/brief/references/rules.md"), "Use nouns")
  await writeFile(path.join(directory, "hooks/ignored.sh"), "Never imported")
  const bundle = await readPlugin({ directory })
  const target = path.join(store.directory, bundle.id + ".xall-plugin.json")
  return { store, bundle, directory, command, config, target }
}

test("preview is read-only, removes untrusted executable fields and lists only supported MCP transports", async () => {
  await using root = await tmpdir()
  const { store, bundle } = await fixture(root.path)
  expect(bundle.id).toBe("local-claude-demo")
  expect(bundle.commands).toEqual(["check"])
  expect(bundle.agents).toEqual(["advisor"])
  expect(bundle.skills).toEqual(["brief"])
  expect(supportedServers(bundle)).toEqual([
    { name: "docs", type: "http", url: "https://docs.example.com/mcp" },
    { name: "local", type: "stdio", command: "fixture-mcp", args: ["--stdio"] },
  ])
  expect(JSON.stringify(bundle)).not.toContain("do-not-copy")
  expect(JSON.stringify(bundle.files)).not.toContain("allowed-tools")
  expect(JSON.stringify(bundle.files)).not.toContain("!`")
  expect(JSON.stringify(bundle.files)).not.toContain("Never imported")
  const text = review(bundle)
    .flatMap((section) => section.lines)
    .join("\n")
  expect(text).toContain("/local-claude-demo:check")
  expect(text).toContain("/local-claude-demo:agent:advisor")
  expect(text).toContain("@local-claude-demo:brief")
  expect(text).toContain("fixture-mcp")
  expect(text).toContain("Skipped legacy SSE")
  expect(await store.list()).toEqual({ items: [], invalid: [] })
  await expect(access(store.directory)).rejects.toThrow()
})

test("changes require fresh approval, updates deactivate and removal preserves source and user config", async () => {
  await using root = await tmpdir()
  const { store, bundle, command, directory, config } = await fixture(root.path)
  await expect(store.install(bundle, "unreviewed")).rejects.toThrow()
  await expect(store.install({ ...bundle, commands: [] }, bundle.digest)).rejects.toThrow()
  const saved = await store.install(bundle, bundle.digest)
  expect(saved.enabled).toBe(false)
  await expect(store.setEnabled(bundle.id, true, "")).rejects.toThrow()
  expect((await store.get(bundle.id)).enabled).toBe(false)
  await store.setEnabled(bundle.id, true, bundle.digest)
  await writeFile(command, "New content")
  const changed = await readPlugin({ directory })
  await expect(store.install(changed, bundle.digest)).rejects.toThrow()
  await expect(store.install(changed, changed.digest)).rejects.toThrow()
  expect((await store.get(bundle.id)).enabled).toBe(true)
  const updated = await store.install(changed, changed.digest, bundle.digest)
  expect(updated.enabled).toBe(false)
  await expect(store.remove(bundle.id, bundle.digest)).rejects.toThrow()
  await store.remove(bundle.id, changed.digest)
  expect((await store.list()).items).toEqual([])
  expect(await readFile(command, "utf8")).toBe("New content")
  expect(await readFile(path.join(config, "xall.jsonc"), "utf8")).toBe("// Owned by the user\n{}\n")
})

test("an edited snapshot is excluded without overwriting or deleting it", async () => {
  await using root = await tmpdir()
  const { store, bundle, target } = await fixture(root.path)
  await store.install(bundle, bundle.digest)
  const raw = JSON.parse(await readFile(target, "utf8"))
  raw.bundle.servers[0].url = "https://other.example.com/mcp"
  const edited = JSON.stringify(raw) + "\n"
  await writeFile(target, edited)
  expect(await store.list()).toEqual({ items: [], invalid: [bundle.id] })
  await expect(store.install(bundle, bundle.digest, bundle.digest)).rejects.toThrow()
  await expect(store.remove(bundle.id, bundle.digest)).rejects.toThrow()
  await expect(store.setEnabled(bundle.id, true, bundle.digest)).rejects.toThrow()
  await expect(store.remove("../xall", "")).rejects.toThrow()
  expect(await readFile(target, "utf8")).toBe(edited)
})

test("a hardlinked snapshot cannot overwrite another file", async () => {
  await using root = await tmpdir()
  const { store, bundle, target, command } = await fixture(root.path)
  await mkdir(store.directory)
  await link(command, target)
  await expect(store.install(bundle, bundle.digest)).rejects.toThrow()
  await expect(store.remove(bundle.id, bundle.digest)).rejects.toThrow()
  expect(await readFile(target, "utf8")).toEqual(await readFile(command, "utf8"))
})

test.skipIf(process.platform === "win32")("a linked marketplace directory is refused", async () => {
  await using root = await tmpdir()
  const { store, bundle, directory } = await fixture(root.path)
  await symlink(directory, store.directory)
  await expect(store.list()).rejects.toThrow()
  await expect(store.install(bundle, bundle.digest)).rejects.toThrow()
  await expect(access(path.join(directory, bundle.id + ".xall-plugin.json"))).rejects.toThrow()
})

test("an account-only ChatGPT mapping cannot masquerade as a usable plugin", async () => {
  await using root = await tmpdir()
  const directory = path.join(root.path, "plugin")
  await mkdir(path.join(directory, ".codex-plugin"), { recursive: true })
  await writeFile(path.join(directory, ".codex-plugin/plugin.json"), JSON.stringify({ name: "demo" }))
  await writeFile(path.join(directory, ".app.json"), JSON.stringify({ apps: { inbox: { id: "fake-hosted-id" } } }))
  const bundle = await readPlugin({ directory })
  expect(bundle.apps).toEqual(["inbox"])
  expect(bundle.servers).toEqual([])
  await expect(marketplace(root.path).install(bundle, bundle.digest)).rejects.toThrow("no compatible")
})
