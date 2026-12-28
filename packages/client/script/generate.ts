import { NodeFileSystem } from "@effect/platform-node"
import { compile, emitEffectImported, emitEffectShape, emitPromise, write } from "@aperfold/httpapi-codegen"
import {
  ClientApi,
  clientNamespace,
  effectOmitEndpoints,
  groupNames,
  promiseOmitEndpoints,
} from "@aperfold/protocol/client"
import { Agent } from "@aperfold/schema/agent"
import { Artifact } from "@aperfold/schema/artifact"
import { Command } from "@aperfold/schema/command"
import { Config } from "@aperfold/schema/config"
import { Credential } from "@aperfold/schema/credential"
import { Event } from "@aperfold/schema/event"
import { EventLog } from "@aperfold/schema/event-log"
import { FileDiff } from "@aperfold/schema/file-diff"
import { FileSystem } from "@aperfold/schema/filesystem"
import { Form } from "@aperfold/schema/form"
import { Generate } from "@aperfold/schema/generate"
import { Instruction } from "@aperfold/schema/instruction"
import { InstructionEntry } from "@aperfold/schema/instruction-entry"
import { Integration } from "@aperfold/schema/integration"
import { Job } from "@aperfold/schema/job"
import { Location } from "@aperfold/schema/location"
import { Mcp } from "@aperfold/schema/mcp"
import { Model } from "@aperfold/schema/model"
import { Money } from "@aperfold/schema/money"
import { Permission } from "@aperfold/schema/permission"
import { PermissionSaved } from "@aperfold/schema/permission-saved"
import { Plugin } from "@aperfold/schema/plugin"
import { Project } from "@aperfold/schema/project"
import { Worktree } from "@aperfold/schema/worktree"
import { AgentAttachment, FileAttachment, Prompt, PromptMention } from "@aperfold/schema/prompt"
import { PromptInput } from "@aperfold/schema/prompt-input"
import { Provider } from "@aperfold/schema/provider"
import { Pty } from "@aperfold/schema/pty"
import { PtyTicket } from "@aperfold/schema/pty-ticket"
import { Question } from "@aperfold/schema/question"
import { Reference } from "@aperfold/schema/reference"
import { AbsolutePath, RelativePath } from "@aperfold/schema/schema"
import { Schedule } from "@aperfold/schema/schedule"
import { Session } from "@aperfold/schema/session"
import { SessionMessage } from "@aperfold/schema/session-message"
import { SessionInbox } from "@aperfold/schema/session-inbox"
import { Shell } from "@aperfold/schema/shell"
import { Skill } from "@aperfold/schema/skill"
import { Snapshot } from "@aperfold/schema/snapshot"
import { UsageLimits } from "@aperfold/schema/usage-limits"
import { Vcs } from "@aperfold/schema/vcs"
import { WebSearch } from "@aperfold/schema/websearch"
import { Workspace } from "@aperfold/schema/workspace"
import { Effect, Schema } from "effect"
import { fileURLToPath } from "url"

const promiseContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: promiseOmitEndpoints,
  namespace: clientNamespace,
  aliases: true,
})
const effectContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: effectOmitEndpoints,
  namespace: clientNamespace,
  aliases: true,
})
const effectTypeReferences = [
  ...namespaceTypes("Agent", "@aperfold/schema/agent", Agent),
  ...namespaceTypes("Artifact", "@aperfold/schema/artifact", Artifact),
  ...namespaceTypes("Command", "@aperfold/schema/command", Command),
  ...namespaceTypes("Config", "@aperfold/schema/config", Config),
  ...namespaceTypes("Credential", "@aperfold/schema/credential", Credential),
  ...namespaceTypes("Event", "@aperfold/schema/event", Event),
  ...namespaceTypes("EventLog", "@aperfold/schema/event-log", EventLog),
  ...namespaceTypes("FileDiff", "@aperfold/schema/file-diff", FileDiff),
  ...namespaceTypes("FileSystem", "@aperfold/schema/filesystem", FileSystem),
  ...namespaceTypes("Form", "@aperfold/schema/form", Form),
  ...namespaceTypes("Generate", "@aperfold/schema/generate", Generate),
  ...namespaceTypes("Instruction", "@aperfold/schema/instruction", Instruction),
  ...namespaceTypes("InstructionEntry", "@aperfold/schema/instruction-entry", InstructionEntry),
  ...namespaceTypes("Integration", "@aperfold/schema/integration", Integration),
  ...namespaceTypes("Job", "@aperfold/schema/job", Job),
  typeReference("Location.PublicRef", "@aperfold/schema/location", Location.PublicRef),
  typeReference("Location.PublicInfo", "@aperfold/schema/location", Location.PublicInfo),
  ...namespaceTypes("Mcp", "@aperfold/schema/mcp", Mcp),
  ...namespaceTypes("Model", "@aperfold/schema/model", Model),
  ...namespaceTypes("Money", "@aperfold/schema/money", Money),
  ...namespaceTypes("Permission", "@aperfold/schema/permission", Permission),
  ...namespaceTypes("PermissionSaved", "@aperfold/schema/permission-saved", PermissionSaved),
  ...namespaceTypes("Plugin", "@aperfold/schema/plugin", Plugin),
  ...namespaceTypes("Project", "@aperfold/schema/project", Project),
  ...namespaceTypes("Worktree", "@aperfold/schema/worktree", Worktree),
  ...namespaceTypes("PromptInput", "@aperfold/schema/prompt-input", PromptInput),
  ...namespaceTypes("Provider", "@aperfold/schema/provider", Provider),
  ...namespaceTypes("Pty", "@aperfold/schema/pty", Pty),
  ...namespaceTypes("PtyTicket", "@aperfold/schema/pty-ticket", PtyTicket),
  ...namespaceTypes("Question", "@aperfold/schema/question", Question),
  ...namespaceTypes("Reference", "@aperfold/schema/reference", Reference),
  ...namespaceTypes("Schedule", "@aperfold/schema/schedule", Schedule),
  ...namespaceTypes("Session", "@aperfold/schema/session", Session),
  ...namespaceTypes("SessionMessage", "@aperfold/schema/session-message", SessionMessage),
  ...namespaceTypes("SessionInbox", "@aperfold/schema/session-inbox", SessionInbox),
  ...namespaceTypes("Shell", "@aperfold/schema/shell", Shell),
  ...namespaceTypes("Skill", "@aperfold/schema/skill", Skill),
  ...namespaceTypes("Snapshot", "@aperfold/schema/snapshot", Snapshot),
  ...namespaceTypes("UsageLimits", "@aperfold/schema/usage-limits", UsageLimits),
  ...namespaceTypes("Vcs", "@aperfold/schema/vcs", Vcs),
  ...namespaceTypes("WebSearch", "@aperfold/schema/websearch", WebSearch),
  ...namespaceTypes("Workspace", "@aperfold/schema/workspace", Workspace),
  typeReference("Prompt", "@aperfold/schema/prompt", Prompt),
  typeReference("PromptMention", "@aperfold/schema/prompt", PromptMention),
  typeReference("FileAttachment", "@aperfold/schema/prompt", FileAttachment),
  typeReference("AgentAttachment", "@aperfold/schema/prompt", AgentAttachment),
  typeReference("AbsolutePath", "@aperfold/schema/schema", AbsolutePath),
  typeReference("RelativePath", "@aperfold/schema/schema", RelativePath),
]

await Effect.runPromise(
  Effect.all(
    [
      write(
        emitPromise(promiseContract, {
          mutableOutputs: true,
        }),
        fileURLToPath(new URL("../src/promise/generated", import.meta.url)),
      ),
      write(
        emitEffectImported(effectContract, {
          module: "../../contract",
          api: "ClientApi",
          shapeModule: "../api/api.js",
        }),
        fileURLToPath(new URL("../src/effect/generated", import.meta.url)),
      ),
      write(
        emitEffectShape(effectContract, {
          typeReferences: effectTypeReferences,
          outputTypes: {
            "event.subscribe": {
              name: "XallEvent",
              import: 'import type { XallEvent } from "@aperfold/protocol/groups/event"',
            },
          },
        }),
        fileURLToPath(new URL("../src/effect/api", import.meta.url)),
      ),
    ],
    { concurrency: 3, discard: true },
  ).pipe(Effect.provide(NodeFileSystem.layer)),
)

function namespaceTypes(namespace: string, module: string, values: object) {
  return Object.entries(values).flatMap(([name, schema]) =>
    Schema.isSchema(schema) ? [typeReference(`${namespace}.${name}`, module, schema)] : [],
  )
}

function typeReference(name: string, module: string, schema: Schema.Top) {
  return {
    schema,
    name,
    import: `import type { ${name.split(".")[0]} } from ${JSON.stringify(module)}`,
  }
}
