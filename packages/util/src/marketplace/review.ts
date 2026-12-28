import { createHash } from "node:crypto"
import type { PluginBundle, PluginListing, PluginServer, PluginVendor } from "./catalog/types.js"

export const vendors: Record<PluginVendor, string> = { openai: "ChatGPT / Codex · OpenAI", claude: "Claude Code" }
export const hostedApps = "Hosted ChatGPT apps and account connections cannot be imported."

export function displayName(item: PluginListing) {
  if (item.displayName && item.displayName !== item.name) return line(item.displayName)
  return item.name.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (character) => character.toUpperCase())
}

/** Strip terminal control sequences and directional overrides even in errors and file previews. */
export function printable(value: string) {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu, "")
}

export function line(value: string) {
  return printable(value).replace(/\s+/g, " ").trim()
}

export function supportedServers(bundle: PluginBundle) {
  // The Tavi Code client supports streamable HTTP and stdio. Legacy SSE needs a different transport.
  return bundle.servers.filter((server) => server.type !== "sse")
}

export function available(bundle: PluginBundle) {
  return !!(bundle.commands.length || bundle.agents.length || bundle.skills.length || supportedServers(bundle).length)
}

export function componentID(bundle: PluginListing, name: string, kind: "command" | "agent" | "skill") {
  return `${bundle.id}:${kind === "agent" ? "agent:" : ""}${name}`
}

export function serverID(bundle: PluginBundle, server: PluginServer) {
  // A changed destination cannot silently reuse the old Connect action. Keep the name
  // stable across edits to unrelated skills so a saved MCP login stays with its endpoint.
  const target = serverFingerprint(serverTarget(server))
  return `mp.${bundle.id}.${server.name}.${target}`
}

export function serverFingerprint(target: string) {
  return createHash("sha256").update(target).digest("hex").slice(0, 12)
}

export function serverIdentity(name: string) {
  const match =
    /^mp\.((?:local-)?(?:openai|claude)-[a-z0-9][a-z0-9_-]{0,63})\.([A-Za-z0-9][A-Za-z0-9_-]{0,63})\.[a-f0-9]{12}$/.exec(
      name,
    )
  if (match) return { id: match[1], name: match[2] }
}

export function serverOwner(name: string) {
  return serverIdentity(name)?.id
}

export function serverTarget(server: PluginServer) {
  return server.type === "stdio" ? JSON.stringify([server.command, ...server.args]) : server.url
}

export function summary(bundle: PluginBundle) {
  const count = (size: number, label: string) => (size ? [`${size} ${label}${size === 1 ? "" : "s"}`] : [])
  return (
    [
      ...count(supportedServers(bundle).length, "MCP server"),
      ...count(bundle.commands.length, "command"),
      ...count(bundle.agents.length, "agent prompt"),
      ...count(bundle.skills.length, "skill"),
    ].join(" · ") || "No compatible components"
  )
}

export type ReviewSection = { label: string; lines: string[]; warning?: boolean }

export function review(bundle: PluginBundle): ReviewSection[] {
  const servers = supportedServers(bundle)
  const sections: ReviewSection[] = [
    {
      label: summary(bundle),
      lines: [
        displayName(bundle),
        line(bundle.description),
        [vendors[bundle.vendor], line(bundle.author), line(bundle.version)].filter(Boolean).join(" · "),
        line(bundle.source),
        `Revision  ${bundle.revision}`,
        `SHA-256   ${bundle.digest}`,
      ].filter(Boolean),
    },
    {
      label: "MCP · connect manually in /mcps",
      lines: servers.flatMap((server) => [server.name + " · " + serverID(bundle, server), "  " + serverTarget(server)]),
    },
    {
      label: "Slash commands",
      lines: bundle.commands.map((name) => "/" + componentID(bundle, name, "command")),
    },
    {
      label: "Agent prompts · current session",
      lines: bundle.agents.map((name) => "/" + componentID(bundle, name, "agent")),
    },
    {
      label: "Skills · select with @ or /skills",
      lines: bundle.skills.map((name) => "@" + componentID(bundle, name, "skill")),
    },
    {
      label: available(bundle) ? "Before you enable" : "Compatibility",
      warning: true,
      lines: [
        "Plugin instructions can influence tool use. Review their contents and trust the source first.",
        "Commands and agent prompts use plain text. Hooks, shell interpolation and permission overrides are ignored.",
        ...(servers.some((server) => server.type === "stdio")
          ? ["Connecting a local MCP runs a process as your user in this workspace and may download packages."]
          : []),
        ...(servers.some((server) => server.type === "http")
          ? ["Connecting a remote MCP contacts its host. Tool inputs may be shared with that service."]
          : []),
        ...(bundle.apps.length ? [`Skipped account apps · ${bundle.apps.map(line).join(", ")}`] : []),
        ...(bundle.vendor === "openai" ? [hostedApps] : []),
        ...bundle.servers
          .filter((server) => server.type === "sse")
          .map((server) => `Skipped legacy SSE · ${server.name}`),
        ...bundle.warnings.map(line),
      ],
    },
  ]
  return sections.filter((section) => section.lines.length)
}
