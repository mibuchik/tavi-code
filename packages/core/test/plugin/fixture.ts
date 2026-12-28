import { Agent } from "@aperfold/core/agent"
import { App } from "@aperfold/core/app"
import { Artifact } from "@aperfold/core/artifact"
import { AISDK } from "@aperfold/core/aisdk"
import { Command } from "@aperfold/core/command"
import { Config } from "@aperfold/core/config"
import { Credential } from "@aperfold/core/credential"
import { Database } from "@aperfold/core/database/database"
import { Environment } from "@aperfold/core/environment/index"
import { FileAccess } from "@aperfold/core/file-access"
import { Flag } from "@aperfold/core/flag"
import { LayerNodePlatform } from "@aperfold/util/effect/app-node-platform"
import { AppProcess } from "@aperfold/util/process"
import { LayerNode } from "@aperfold/util/effect/layer-node"
import { Bus } from "@aperfold/core/bus"
import { FileSystem } from "@aperfold/core/filesystem"
import { FSUtil } from "@aperfold/util/fs-util"
import { Global } from "@aperfold/util/global"
import { Form } from "@aperfold/core/form"
import { Generate } from "@aperfold/core/generate"
import { InstructionDiscovery } from "@aperfold/core/instruction-discovery"
import { Integration } from "@aperfold/core/integration"
import { Job } from "@aperfold/core/job"
import { KV } from "@aperfold/core/kv"
import { Location } from "@aperfold/core/location"
import { Mcp } from "@aperfold/core/mcp/index"
import { Model } from "@aperfold/core/model"
import { Npm } from "@aperfold/util/npm"
import { Plugin } from "@aperfold/core/plugin"
import { PluginHooks } from "@aperfold/core/plugin/hooks"
import { Provider } from "@aperfold/core/provider"
import { Session } from "@aperfold/core/session"
import { SharedCache } from "@aperfold/core/shared-cache"
import { InstructionEntry } from "@aperfold/core/session/instruction-entry"
import { PersistentPty } from "@aperfold/core/persistent-pty"
import { LocationServiceMap } from "@aperfold/core/location-service-map"
import { AppNodeBuilder } from "@aperfold/core/effect/app-node-builder"
import { Permission } from "@aperfold/core/permission"
import { Reference } from "@aperfold/core/reference"
import { Rpc } from "@aperfold/core/rpc"
import { Skill } from "@aperfold/core/skill"
import { SkillDiscovery } from "@aperfold/core/skill/discovery"
import { Watcher } from "@aperfold/core/filesystem/watcher"
import { Tool } from "@aperfold/core/tool"
import { Vcs } from "@aperfold/core/vcs"
import { WebSearch } from "@aperfold/core/websearch"
import { Worktree } from "@aperfold/core/worktree"
import { WorktreeStrategies } from "@aperfold/core/worktree/strategies"
import { Effect, Layer } from "effect"
import { tempLocationLayer } from "../fixture/location"
import { emptyMcpLayer } from "../fixture/mcp"
import { offlineModels } from "../fixture/models"

const npmLayer = Layer.succeed(
  Npm.Service,
  Npm.Service.of({
    add: (name) => Effect.succeed({ directory: "", name }),
    resolve: (name) => Effect.succeed({ directory: "", name }),
    check: () => Effect.succeed(false),
    update: (name) => Effect.succeed({ directory: "", name }),
    which: () => Effect.undefined,
  }),
)

const generateLayer = Layer.succeed(
  Generate.Service,
  Generate.Service.of({
    text: () => Effect.succeed(""),
    image: () => Effect.die("unused"),
    decisions: () => Effect.die("unused"),
  }),
)

const configLayer = Config.testLayer()

const permissionLayer = Layer.succeed(
  Permission.Service,
  Permission.Service.of({
    close: Effect.void,
    ask: (input) => Effect.succeed({ id: input.id ?? Permission.ID.create(), effect: "ask" }),
    assert: () => Effect.void,
    assertNotDenied: () => Effect.void,
    allows: () => Effect.succeed(false),
    reply: () => Effect.void,
    get: () => Effect.succeed(undefined),
    forSession: () => Effect.succeed([]),
    list: () => Effect.succeed([]),
  }),
)

export const makePluginTestLayer = (permission = permissionLayer, generate = generateLayer) =>
  AppNodeBuilder.build(
    LayerNode.group([
      App.node,
      AppProcess.node,
      FileSystem.node,
      FSUtil.node,
      Location.node,
      Npm.node,
      Credential.node,
      Config.node,
      Flag.node,
      Database.node,
      Environment.node,
      FileAccess.node,
      Global.node,
      Bus.node,
      Form.node,
      Generate.node,
      LayerNodePlatform.httpClient,
      Plugin.node,
      Agent.node,
      Artifact.node,
      AISDK.node,
      Provider.node,
      Model.node,
      Command.node,
      InstructionDiscovery.node,
      Integration.node,
      Job.node,
      KV.node,
      Mcp.node,
      Session.node,
      SharedCache.node,
      InstructionEntry.node,
      PersistentPty.node,
      LocationServiceMap.node,
      Permission.node,
      PluginHooks.node,
      Reference.node,
      Rpc.node,
      Skill.node,
      SkillDiscovery.node,
      Tool.node,
      Vcs.node,
      Watcher.node,
      WebSearch.node,
      Worktree.node,
      WorktreeStrategies.node,
    ]),
    [
      Location.node.replace(tempLocationLayer),
      Npm.node.replace(npmLayer),
      Config.node.replace(configLayer),
      Mcp.node.replace(emptyMcpLayer),
      Generate.node.replace(generate),
      Permission.node.replace(permission),
      offlineModels,
    ],
  ).pipe(Layer.provideMerge(configLayer))

export const PluginTestLayer = makePluginTestLayer()
