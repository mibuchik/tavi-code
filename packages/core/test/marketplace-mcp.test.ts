import { expect, test } from "bun:test"
import { launchEnvironment, matchesApproval } from "@aperfold/core/mcp/marketplace"
import { checkAuthorizationUrl, connector, guardedFetch, isPublicAddress } from "@aperfold/core/mcp/marketplace-fetch"
import { serverFingerprint, serverOwner } from "@aperfold/util/marketplace/review"
import path from "node:path"
import { MockAgent, type buildConnector } from "undici/index.js"

test("the plugin namespace binds a reviewed target and rejects injected execution settings", () => {
  const command = ["fixture-mcp", "--demo"]
  const url = "https://docs.example.com/mcp"
  const local = "mp.local-claude-demo.tools." + serverFingerprint(JSON.stringify(command))
  const remote = "mp.openai-demo.tools." + serverFingerprint(url)
  expect(serverOwner(local)).toBe("local-claude-demo")
  expect(serverOwner(remote)).toBe("openai-demo")
  expect(serverOwner("mp.other.tools")).toBeUndefined()
  expect(matchesApproval(local, { type: "local", disabled: true, command })).toBe(true)
  expect(matchesApproval(local, { type: "local", disabled: true, command: ["changed"] })).toBe(false)
  expect(matchesApproval(local, { type: "local", disabled: true, command, cwd: "/other" })).toBe(false)
  expect(matchesApproval(local, { type: "local", disabled: true, command, environment: { INJECTED: "value" } })).toBe(
    false,
  )
  expect(matchesApproval(remote, { type: "remote", disabled: true, url })).toBe(true)
  expect(matchesApproval(remote, { type: "remote", disabled: true, url: url + "/other" })).toBe(false)
  expect(matchesApproval(remote, { type: "remote", disabled: true, url, headers: { Authorization: "secret" } })).toBe(
    false,
  )
  expect(matchesApproval(remote, { type: "remote", url })).toBe(false)
})

test("plugin stdio receives only basic environment values with an absolute search path", () => {
  const directory = path.resolve("bin")
  expect(
    launchEnvironment({
      HOME: directory,
      PATH: [".", directory, "relative", ""].join(path.delimiter),
      API_KEY: "secret",
      NODE_OPTIONS: "--require untrusted",
      XALL_SERVER_PASSWORD: "secret",
    }),
  ).toEqual({ HOME: directory, PATH: directory })
})

test("DNS policy blocks private, special-use and embedded addresses", () => {
  for (const address of [
    "127.0.0.1",
    "10.1.2.3",
    "100.64.0.1",
    "169.254.169.254",
    "192.168.1.1",
    "168.63.129.16",
    "0.0.0.0",
    "192.0.2.10",
    "224.0.0.1",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:8.8.8.8",
    "64:ff9b::a00:1",
    "2001:db8::2",
    "2002:7f00:1::1",
    "not an address",
  ])
    expect(isPublicAddress(address)).toBe(false)
  expect(isPublicAddress("8.8.8.8")).toBe(true)
  expect(isPublicAddress("2606:4700:4700::1111")).toBe(true)
})

test("the connector pins the first checked address and preserves TLS hostname without a second resolution", async () => {
  let lookups = 0
  const opened: buildConnector.Options[] = []
  const open: buildConnector.connector = (options, callback) => {
    opened.push(options)
    callback(new Error("test socket"), null)
  }
  const addresses = ["8.8.8.8"]
  const connect = connector(async () => {
    lookups++
    return addresses.map((address) => ({ address }))
  }, open)
  const run = (hostname: string) =>
    new Promise((resolve) => {
      connect({ hostname, port: "443", protocol: "https:" }, (error) => resolve(error?.message))
    })
  expect(await run("docs.example.com")).toBe("test socket")
  expect(lookups).toBe(1)
  expect(opened).toEqual([
    {
      hostname: "8.8.8.8",
      servername: "docs.example.com",
      host: "docs.example.com",
      port: "443",
      protocol: "https:",
    },
  ])
  addresses.push("127.0.0.1")
  expect(await run("docs.example.com")).toContain("public addresses")
  expect(await run("localhost")).toContain("public HTTPS")
  expect(opened).toHaveLength(1)
})

test("plugin HTTP rejects redirects, intranet or non-TLS URLs, including OAuth discovery requests", async () => {
  const agent = new MockAgent()
  agent.disableNetConnect()
  const base = "https://docs.example.com"
  const send = guardedFetch(agent)
  try {
    for (const url of [
      "http://docs.example.com",
      "https://docs.local/mcp",
      "https://example.com:8080",
      "https://127.0.0.1",
      "https://[::1]",
      "https://login:secret@example.com",
    ])
      await expect(send(url)).rejects.toThrow()
    agent.get(base).intercept({ path: "/mcp" }).reply(200, "connected")
    expect(await (await send(base + "/mcp")).text()).toBe("connected")
    agent.get(base).intercept({ path: "/token" }).reply(401, JSON.stringify({ error: "invalid_client" }))
    const failure = await send(base + "/token")
    expect(failure).toBeInstanceOf(Response)
    expect(await failure.json()).toEqual({ error: "invalid_client" })
    agent
      .get(base)
      .intercept({ path: "/redirect" })
      .reply(302, "", { headers: { location: base + "/next" } })
    agent.get(base).intercept({ path: "/next" }).reply(200, "unexpected redirect")
    await expect(send(base + "/redirect", { redirect: "follow" })).rejects.toThrow()
    expect(agent.pendingInterceptors().map((item) => item.path)).toEqual(["/next"])
  } finally {
    await agent.close()
  }
})

test("an unsafe sign-in link is rejected before passing it to the system browser", async () => {
  const remote = new URL("https://id.example.com/sign-in")
  const internal = async () => [{ address: "172.16.1.2" }]
  await expect(checkAuthorizationUrl(remote, internal)).rejects.toThrow("public addresses")
  await expect(checkAuthorizationUrl(new URL("file:///tmp/login"), internal)).rejects.toThrow("public HTTPS")
  await checkAuthorizationUrl(remote, async () => [{ address: "8.8.8.8" }])
})
