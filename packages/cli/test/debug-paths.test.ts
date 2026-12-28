import { describe, expect, test } from "bun:test"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

describe("debug paths command", () => {
  test("is included in troubleshooting help", async () => {
    const [debug, paths] = await Promise.all([cli(["debug", "--help"]), cli(["debug", "paths", "--help"])])

    expect(debug.exitCode).toBe(0)
    expect(debug.stdout).toContain("paths")
    expect(debug.stdout).toContain("Show global paths (data, config, cache, state)")
    expect(paths.exitCode).toBe(0)
    expect(paths.stdout).toContain("tavi debug paths [flags]")
  })

  test("prints resolved global paths without starting a server", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "opencode-debug-paths-"))

    try {
      const result = await cli(["debug", "paths"], {
        XDG_DATA_HOME: path.join(root, "data"),
        XDG_CONFIG_HOME: path.join(root, "config"),
        XDG_CACHE_HOME: path.join(root, "cache"),
        XDG_STATE_HOME: path.join(root, "state"),
      })
      const paths = Object.fromEntries(
        result.stdout
          .trim()
          .split("\n")
          .map((line) => line.trim().split(/\s+/, 2)),
      )

      expect({ exitCode: result.exitCode, stderr: result.stderr }).toEqual({ exitCode: 0, stderr: "" })
      expect(paths).toMatchObject({
        home: os.homedir(),
        data: path.join(root, "data", "tavi"),
        config: path.join(root, "config", "tavi"),
        cache: path.join(root, "cache", "tavi"),
        state: path.join(root, "state", "tavi"),
        bin: path.join(root, "cache", "tavi", "bin"),
        log: path.join(root, "data", "tavi", "log"),
        repos: path.join(root, "data", "tavi", "repos"),
      })
      expect(paths.tmp).toBeTruthy()
      expect(await Bun.file(path.join(root, "state", "tavi", "service-local.json")).exists()).toBe(false)
    } finally {
      await fs.rm(root, { recursive: true, force: true })
    }
  })
})

async function cli(args: string[], env?: Record<string, string>) {
  const child = Bun.spawn([process.execPath, "run", path.join(import.meta.dir, "../src/index.ts"), ...args], {
    cwd: path.join(import.meta.dir, ".."),
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  return { stdout, stderr, exitCode }
}

test("upgrades keep the old config and database while honoring an explicit Tavi override", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "tavi-paths-"))
  try {
    const env = {
      XDG_DATA_HOME: path.join(root, "data"),
      XDG_CONFIG_HOME: path.join(root, "config"),
      XDG_CACHE_HOME: path.join(root, "cache"),
      XDG_STATE_HOME: path.join(root, "state"),
    }
    const config = path.join(env.XDG_CONFIG_HOME, "xall")
    const data = path.join(env.XDG_DATA_HOME, "xall")
    await fs.mkdir(config, { recursive: true })
    await fs.mkdir(data, { recursive: true })
    const legacy = await cli(["debug", "paths"], env)
    expect(legacy.exitCode).toBe(0)
    expect(legacy.stdout).toContain(config)
    expect(legacy.stdout).toContain(path.join(data, "xall-local.db"))
    const custom = path.join(root, "custom")
    const explicit = await cli(["debug", "paths", "config"], { ...env, TAVI_CONFIG_DIR: custom, XALL_CONFIG_DIR: config })
    expect(explicit.stdout.trim()).toBe(custom)
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})
