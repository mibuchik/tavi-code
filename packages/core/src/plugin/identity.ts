export * as IdentityPlugin from "./identity.js"

import { SystemPart } from "@aperfold/ai/effect"
import { define } from "@aperfold/plugin/effect/plugin"
import type { SessionHooks } from "@aperfold/plugin/effect/session"
import { Model } from "@aperfold/schema/model"
import { taviModel } from "@aperfold/util/tavi-model"
import { Effect } from "effect"
import { OptimizePlugin } from "./optimize.js"

export function identity(model: { readonly name: string; readonly ref: Model.Ref }) {
  const name = model.name === model.ref.id ? (taviModel(model.ref)?.name ?? model.name) : model.name
  return [
    "# Runtime Identity",
    "- Product: Tavi Code by Aperfold",
    "- Assistant: Tavi",
    `- Model: ${name}`,
    `- Provider ID: ${model.ref.providerID}`,
    `- Model ID: ${model.ref.id}`,
  ].join("\n")
}

export const Plugin = define({
  id: "xall.prompt.identity",
  effect: Effect.fn("IdentityPlugin")(function* (ctx) {
    const hook = (event: SessionHooks["context"]) =>
      Effect.gen(function* () {
        const model = yield* OptimizePlugin.resolveModel(ctx, event)
        event.system.splice(1, 0, SystemPart.make(identity({ name: model.name, ref: event.model })))
      }).pipe(Effect.catch(() => Effect.void))
    yield* ctx.session.hook("context", hook)
    yield* ctx.session.hook("compaction", hook)
    yield* ctx.session.hook("generate", hook)
  }),
})
