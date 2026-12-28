import { Argument, Flag } from "effect/cli"
import { Spec } from "../framework/spec"

const source = Argument.String("source").pipe(
  Argument.withDescription("openai/name, claude/name, optionally @revision, or a local plugin directory"),
)
const id = Argument.String("id").pipe(Argument.withDescription("Installed ID from tavi marketplace list"))
const server = Argument.String("server").pipe(Argument.withDescription("MCP server name from the plugin preview"))
const approve = Flag.String("approve").pipe(Flag.withDescription("Full SHA-256 from preview or show after review"))
const format = Flag.Literals("format", ["default", "json"]).pipe(
  Flag.withDescription("Output format"),
  Flag.withDefault("default"),
)
const file = Flag.String("file").pipe(Flag.withDescription("View one of the listed text files"), Flag.optional)

export const Marketplace = Spec.make("marketplace", {
  description: "Browse ChatGPT / Codex and Claude Code plugins, review local bundles and manage Tavi Code imports",
  commands: [
    Spec.make("search", {
      description: "Search the public plugin catalogs",
      params: {
        query: Argument.String("query").pipe(Argument.optional),
        source: Flag.Literals("source", ["all", "openai", "claude"]).pipe(Flag.withDefault("all")),
        format,
      },
    }),
    Spec.make("preview", {
      description: "Review an online or local plugin without installing it",
      params: { source, file, format },
    }),
    Spec.make("install", {
      description: "Save a reviewed snapshot, initially disabled",
      params: {
        source,
        approve,
        replace: Flag.String("replace").pipe(
          Flag.withDescription("Current installed SHA-256 when replacing a plugin"),
          Flag.optional,
        ),
      },
    }),
    Spec.make("list", {
      description: "List installed snapshots and activation status",
      params: { format },
    }),
    Spec.make("show", {
      description: "Review an installed snapshot offline",
      params: { id, file, format },
    }),
    Spec.make("enable", {
      description: "Enable reviewed prompts and skills. MCP servers wait for a manual connection",
      params: { id, approve },
    }),
    Spec.make("disable", { description: "Disable a plugin and disconnect its MCP servers", params: { id } }),
    Spec.make("connect", {
      description: "Run one reviewed MCP server for this directory in the local background service",
      params: { id, server, approve },
    }),
    Spec.make("disconnect", {
      description: "Disconnect one plugin MCP server in this directory",
      params: { id, server },
    }),
    Spec.make("remove", {
      description: "Remove only the managed snapshot, leaving the source and settings untouched",
      params: { id },
    }),
  ],
})
