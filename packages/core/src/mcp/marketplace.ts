import type { Mcp } from "@aperfold/schema/mcp"
import { serverFingerprint } from "@aperfold/util/marketplace/review"
import path from "node:path"

// The server name binds the approval screen to the actual destination. If a conflicting
// config, workspace, or later transform changes that destination, fail before any I/O.
export function matchesApproval(name: string, config: Mcp.ServerConfig) {
  if (!config.disabled || config.pool) return false
  if (config.type === "remote" && (config.headers || config.oauth)) return false
  if (config.type === "local" && (config.environment || config.cwd)) return false
  const target = config.type === "local" ? JSON.stringify(config.command) : config.url
  return name.endsWith("." + serverFingerprint(target))
}

// Imported stdio processes still run as the user, but do not receive API keys, server
// credentials, startup hooks or other arbitrary values from the host environment.
export function launchEnvironment(env: NodeJS.ProcessEnv) {
  const result: Record<string, string> = {}
  for (const name of [
    "HOME",
    "USER",
    "LANG",
    "LC_ALL",
    "TMPDIR",
    "TEMP",
    "TMP",
    "SystemRoot",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "PATHEXT",
    "ComSpec",
  ]) {
    const value = env[name]
    if (value) result[name] = value
  }
  result.PATH = (env.PATH || "")
    .split(path.delimiter)
    .filter((directory) => path.isAbsolute(directory))
    .join(path.delimiter)
  return result
}
