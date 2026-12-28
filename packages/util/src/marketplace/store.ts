import { randomUUID } from "node:crypto"
import { constants } from "node:fs"
import { link, lstat, mkdir, open, readdir, rename, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { Flock } from "../flock.js"
import { validatePlugin, type PluginBundle } from "./catalog/index.js"
import { available } from "./review.js"

export type InstalledPlugin = { bundle: PluginBundle; enabled: boolean }
export type Inventory = { items: InstalledPlugin[]; invalid: string[] }

export const directoryName = "marketplace"
const extension = ".xall-plugin.json"
const format = "xall.marketplace.v1"
const validID = /^(?:local-)?(?:openai|claude)-[a-z0-9][a-z0-9_-]{0,63}$/

function missing(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT"
}

function encode({ bundle, enabled }: InstalledPlugin) {
  return JSON.stringify({ format, enabled: enabled ? bundle.digest : null, bundle }) + "\n"
}

function approve(bundle: PluginBundle, digest: string) {
  if (digest !== bundle.digest) throw new Error("The plugin has changed. Preview it again before continuing.")
}

/** One private, immutable-content snapshot per plugin. No project files or shared settings are edited. */
export function marketplace(config: string) {
  const directory = path.join(config, directoryName)
  const file = (id: string) => {
    if (!validID.test(id)) throw new Error("Invalid plugin ID. Use an ID from tavi marketplace list.")
    return path.join(directory, id + extension)
  }

  async function checkDirectory(create = false) {
    if (create) await mkdir(directory, { recursive: true, mode: 0o700 })
    const info = await lstat(directory).catch((error) => {
      if (!missing(error)) throw error
    })
    if (!info) return false
    if (!info.isDirectory()) throw new Error("Tavi Code needs a real marketplace directory, without symbolic links.")
    return true
  }

  async function read(id: string): Promise<InstalledPlugin | undefined> {
    const target = file(id)
    const info = await lstat(target).catch((error) => {
      if (!missing(error)) throw error
    })
    if (!info) return
    const invalid = () => new Error(`Invalid or edited snapshot for ${id}. No changes made to ${target}.`)
    if (!info.isFile() || info.nlink !== 1 || info.size > 8 * 1024 * 1024 + 1024) throw invalid()
    const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))
    try {
      const current = await handle.stat()
      if (
        !current.isFile() ||
        current.nlink !== 1 ||
        current.dev !== info.dev ||
        current.ino !== info.ino ||
        current.size !== info.size
      )
        throw invalid()
      const raw = await handle.readFile("utf8")
      const data = JSON.parse(raw)
      if (data?.format !== format) throw invalid()
      const bundle = validatePlugin(data.bundle)
      if (bundle.id !== id) throw invalid()
      const item = { bundle, enabled: data.enabled === bundle.digest }
      // Do not discard extra fields or edits a user may have made to a managed file.
      if (raw !== encode(item)) throw invalid()
      return item
    } catch {
      throw invalid()
    } finally {
      await handle.close()
    }
  }

  async function get(id: string) {
    const current = (await checkDirectory()) && (await read(id))
    if (!current) throw new Error("Plugin not installed. Use tavi marketplace list to see installed IDs.")
    return current
  }

  async function list(): Promise<Inventory> {
    const result: Inventory = { items: [], invalid: [] }
    if (!(await checkDirectory())) return result
    for (const name of (await readdir(directory)).sort()) {
      if (!name.endsWith(extension)) continue
      const id = name.slice(0, -extension.length)
      if (!validID.test(id)) continue
      try {
        const item = await read(id)
        if (item) result.items.push(item)
      } catch {
        result.invalid.push(id)
      }
    }
    return result
  }

  async function change<T>(id: string, apply: (target: string) => Promise<T>) {
    const target = file(id)
    await checkDirectory(true)
    return Flock.withLock(target, () => apply(target), { dir: directory, timeoutMs: 10_000 })
  }

  async function write(target: string, item: InstalledPlugin, replace: boolean) {
    const temporary = path.join(directory, `.${randomUUID()}.tmp`)
    await writeFile(temporary, encode(item), { mode: 0o600, flag: "wx" })
    try {
      if (replace) await rename(temporary, target)
      else await link(temporary, target) // Atomic create without replacing an existing file.
    } finally {
      await unlink(temporary).catch((error) => {
        if (!missing(error)) throw error
      })
    }
    return item
  }

  async function install(preview: PluginBundle, digest: string, replace?: string) {
    const bundle = validatePlugin(structuredClone(preview))
    approve(bundle, digest)
    if (!available(bundle)) throw new Error("This plugin has no compatible Tavi Code components.")
    return change(bundle.id, async (target) => {
      const current = await read(bundle.id)
      if (current) {
        if (current.bundle.digest === digest) return current
        if (!replace) throw new Error(`${bundle.id} is installed. Review its current digest before replacing it.`)
        approve(current.bundle, replace)
      } else if (replace) throw new Error("The previous installation no longer exists.")
      // New content never inherits an earlier approval to run.
      return write(target, { bundle, enabled: false }, !!current)
    })
  }

  function setEnabled(id: string, enabled: boolean, digest: string) {
    return change(id, async (target) => {
      const current = await get(id)
      approve(current.bundle, digest)
      if (current.enabled === enabled) return current
      return write(target, { ...current, enabled }, true)
    })
  }

  function remove(id: string, digest: string) {
    return change(id, async (target) => {
      const current = await get(id)
      approve(current.bundle, digest)
      await unlink(target)
    })
  }

  return { directory, get, list, install, setEnabled, remove }
}
