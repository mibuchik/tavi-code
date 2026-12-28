import { expect, test } from "bun:test"
import { SystemPart } from "@aperfold/ai/effect"
import { Agent } from "@aperfold/core/agent"
import { IdentityPlugin } from "@aperfold/core/plugin/identity"
import { Plugin } from "@aperfold/core/plugin"
import { PluginHooks } from "@aperfold/core/plugin/hooks"
import { PluginHost } from "@aperfold/core/plugin/host"
import { Session } from "@aperfold/core/session"
import type { SessionHooks } from "@aperfold/plugin/effect/session"
import { Model } from "@aperfold/schema/model"
import { Provider } from "@aperfold/core/provider"
import { Effect } from "effect"
import { testEffect } from "../lib/effect"
import { PluginTestLayer } from "./fixture"

const it = testEffect(PluginTestLayer)

test("formats the model identity part", () => {
  expect(
    IdentityPlugin.identity({
      name: "GPT-4o mini",
      ref: Model.Ref.make({ providerID: Provider.ID.make("openai"), id: Model.ID.make("gpt-4o-mini") }),
    }),
  ).toBe(
    [
      "# Runtime Identity",
      "- Product: Tavi Code by Aperfold",
      "- Assistant: Tavi",
      "- Model: GPT-4o mini",
      "- Provider ID: openai",
      "- Model ID: gpt-4o-mini",
    ].join("\n"),
  )
})

test("keeps the assistant, model and transport ID distinct before the catalog loads", () => {
  const ref = Model.Ref.make({ providerID: Provider.ID.make("ollama"), id: Model.ID.make("xallbi-nam:latest") })
  const text = IdentityPlugin.identity({ name: ref.id, ref })
  expect(text).toContain("- Assistant: Tavi")
  expect(text).toContain("- Model: Thread 1")
  expect(text).toContain("- Model ID: xallbi-nam:latest")
})

const identity = (name: string, id: string) =>
  [
    "# Runtime Identity",
    "- Product: Tavi Code by Aperfold",
    "- Assistant: Tavi",
    `- Model: ${name}`,
    "- Provider ID: test",
    `- Model ID: ${id}`,
  ].join("\n")

const context = (id: string): SessionHooks["context"] => ({
  sessionID: Session.ID.make("ses_model_identity"),
  agent: Agent.ID.make("build"),
  model: Model.Ref.make({ providerID: Provider.ID.make("test"), id: Model.ID.make(id) }),
  system: [SystemPart.make("Agent prompt"), SystemPart.make("Initial context")],
  messages: [],
  tools: {},
  options: {},
})

it.effect("inserts the structured model block after the agent prompt", () =>
  Effect.gen(function* () {
    const catalog = yield* Provider.Service
    const hooks = yield* PluginHooks.Service
    const plugins = yield* Plugin.Service
    const pluginHost = yield* PluginHost.make(plugins, "test")
    yield* catalog.transform((editor) => {
      editor.models.update(Provider.ID.make("test"), Model.ID.make("meta/muse-spark-1.1"), (model) => {
        model.name = "Muse Spark"
      })
    })
    yield* IdentityPlugin.Plugin.effect(pluginHost)

    const named = context("meta/muse-spark-1.1")
    yield* hooks.trigger("session", "context", named)
    expect(named.system.map((part) => part.text)).toEqual([
      "Agent prompt",
      identity("Muse Spark", "meta/muse-spark-1.1"),
      "Initial context",
    ])

    const fallback = context("unknown-model")
    yield* hooks.trigger("session", "context", fallback)
    expect(fallback.system.map((part) => part.text)).toEqual([
      "Agent prompt",
      identity("unknown-model", "unknown-model"),
      "Initial context",
    ])
  }),
)
