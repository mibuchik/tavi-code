#!/usr/bin/env node
/**
 * Tavi Code npm launcher (Linux x64 & Windows x64).
 * Downloads the exact matching GitHub Release binary, verifies SHA-256 against SHA256SUMS.txt,
 * caches it locally, and forwards execution to `tavi` / `tavi.exe`.
 */

import { createHash } from "node:crypto"
import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const REPO = "mibuchik/tavi-code"
const PKG_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "package.json")
const VERSION = JSON.parse(fs.readFileSync(PKG_PATH, "utf-8")).version
const TAG = `v${VERSION}`
const BASE_URL = `https://github.com/${REPO}/releases/download/${TAG}`

function cacheRoot() {
  if (process.platform === "win32") {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local")
    return path.join(base, "tavi-code", TAG)
  }
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache")
  return path.join(base, "tavi-code", TAG)
}

async function fetchBuffer(url) {
  const res = await fetch(url, { redirect: "follow" })
  if (!res.ok) {
    throw new Error(`Download failed (${res.status} ${res.statusText}): ${url}`)
  }
  return Buffer.from(await res.arrayBuffer())
}

function parseChecksum(sumsText, filename) {
  for (const line of sumsText.split(/\r?\n/)) {
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line.trim())
    if (match && match[2].trim() === filename) {
      return match[1].toLowerCase()
    }
  }
  return undefined
}

async function downloadVerified(dir, suffix) {
  console.error(`[tavi-code] Fetching SHA256SUMS.txt (${TAG})...`)
  const sumsText = (await fetchBuffer(`${BASE_URL}/SHA256SUMS.txt`)).toString("utf-8")
  const archive = ["tavi", "xall"].flatMap((binary) => {
    const filename = `${binary}-code-${VERSION}-${suffix}`
    const expected = parseChecksum(sumsText, filename)
    return expected ? [{ filename, binary, expected }] : []
  })[0]
  if (!archive) throw new Error(`No checksum for ${suffix} in ${TAG}`)
  const { filename, binary, expected } = archive
  const destFile = path.join(dir, filename)

  console.error(`[tavi-code] Downloading ${filename}...`)
  const data = await fetchBuffer(`${BASE_URL}/${filename}`)
  const actual = createHash("sha256").update(data).digest("hex")
  if (actual !== expected) {
    throw new Error(`SHA-256 mismatch for ${filename}! expected=${expected} actual=${actual}`)
  }

  fs.mkdirSync(path.dirname(destFile), { recursive: true })
  const tmp = `${destFile}.tmp.${process.pid}`
  fs.writeFileSync(tmp, data)
  fs.renameSync(tmp, destFile)
  console.error(`[tavi-code] Verified SHA-256 (${actual.slice(0, 12)}...).`)
  return { archivePath: destFile, binary }
}

async function ensureBinary() {
  const platform = process.platform
  const arch = process.arch
  if (arch !== "x64" || (platform !== "linux" && platform !== "win32")) {
    throw new Error(
      `Unsupported platform ${platform}/${arch}. Prebuilt binaries target linux-x64 and win32-x64. ` +
        `Build from source: https://github.com/${REPO}`,
    )
  }

  const dir = cacheRoot()
  if (platform === "linux") {
    const binPath = path.join(dir, "tavi")
    if (fs.existsSync(binPath)) return binPath
    const { archivePath, binary } = await downloadVerified(dir, "linux-x64.tar.gz")
    const tar = spawnSync("tar", ["-xzf", archivePath, "-C", dir, binary], { stdio: "inherit" })
    if (tar.status !== 0) {
      throw new Error(`Failed to extract ${archivePath} (exit ${tar.status})`)
    }
    fs.rmSync(archivePath, { force: true })
    if (binary !== "tavi") fs.renameSync(path.join(dir, binary), binPath)
    fs.chmodSync(binPath, 0o755)
    return binPath
  }

  const exePath = path.join(dir, "tavi.exe")
  if (fs.existsSync(exePath)) return exePath
  const { archivePath, binary } = await downloadVerified(dir, "win-x64.zip")
  const ps = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${dir.replace(/'/g, "''")}' -Force`,
    ],
    { stdio: "inherit" },
  )
  if (ps.status !== 0) {
    throw new Error(`Failed to extract ${archivePath} (exit ${ps.status})`)
  }
  fs.rmSync(archivePath, { force: true })
  if (binary !== "tavi") fs.renameSync(path.join(dir, `${binary}.exe`), exePath)
  return exePath
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes("--launcher-version")) {
    console.log(VERSION)
    return
  }
  const bin = await ensureBinary()
  const child = spawn(bin, args, { stdio: "inherit" })
  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal)
      return
    }
    process.exit(code ?? 0)
  })
}

main().catch((err) => {
  console.error(`[tavi-code] ERROR: ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
