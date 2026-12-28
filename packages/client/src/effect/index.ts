// TODO: Keep additional network capabilities inside Schema and Protocol as the client grows; /effect must never import
// Core or Server. Preserve these datatype exports so internal model reorganizations do not require caller migrations.
import type { Effect } from "effect"
import type { Xall } from "./client.js"

export * from "./generated/index"
export { Xall as Tavi, Xall } from "./client.js"
export type {
  AgentApi,
  AppApi,
  CommandApi,
  ConfigApi,
  EventApi,
  IntegrationApi,
  ModelApi,
  PluginApi,
  ProviderApi,
  ReferenceApi,
  RpcApi,
  RpcClient,
  WebSearchApi,
  SessionApi,
  SkillApi,
} from "./api.js"
export { Agent } from "@aperfold/schema/agent"
export { Command } from "@aperfold/schema/command"
export { Config } from "@aperfold/schema/config"
export { Credential } from "@aperfold/schema/credential"
export { Event } from "@aperfold/schema/event"
export { EventLog } from "@aperfold/schema/event-log"
export { FileSystem } from "@aperfold/schema/filesystem"
export { Form } from "@aperfold/schema/form"
export { Integration } from "@aperfold/schema/integration"
export { Location } from "@aperfold/schema/location"
export { Model } from "@aperfold/schema/model"
export { Permission } from "@aperfold/schema/permission"
export { PermissionSaved } from "@aperfold/schema/permission-saved"
export { Project } from "@aperfold/schema/project"
export { Worktree } from "@aperfold/schema/worktree"
export { Vcs } from "@aperfold/schema/vcs"
export { Provider } from "@aperfold/schema/provider"
export { Pty } from "@aperfold/schema/pty"
export { Question } from "@aperfold/schema/question"
export { Reference } from "@aperfold/schema/reference"
export { WebSearch } from "@aperfold/schema/websearch"
export { AbsolutePath, RelativePath } from "@aperfold/schema/schema"
export { Session } from "@aperfold/schema/session"
export { SessionInbox } from "@aperfold/schema/session-inbox"
export { SessionMessage } from "@aperfold/schema/session-message"
export { Skill } from "@aperfold/schema/skill"
export { Prompt } from "@aperfold/schema/prompt"
export { PromptInput } from "@aperfold/schema/prompt-input"
export type { XallEvent as TaviEvent, XallEvent } from "@aperfold/protocol/groups/event"
export type XallClient = Effect.Success<ReturnType<typeof Xall.make>>
export type TaviClient = XallClient
