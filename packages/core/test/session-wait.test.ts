import { describe, expect } from "bun:test"
import { Effect, Layer } from "effect"
import { Database } from "@aperfold/core/database/database"
import { AppNodeBuilder } from "@aperfold/core/effect/app-node-builder"
import { LayerNode } from "@aperfold/util/effect/layer-node"
import { Bus } from "@aperfold/core/bus"
import { Location } from "@aperfold/core/location"
import { Project } from "@aperfold/core/project"
import { AbsolutePath } from "@aperfold/core/schema"
import { Session } from "@aperfold/core/session"
import { SessionProjector } from "@aperfold/core/session/projector"
import { SessionExecution } from "@aperfold/core/session/execution"
import { SessionStore } from "@aperfold/core/session/store"
import { testEffect } from "./lib/effect"
import { globalProjectNode } from "./lib/project"

const location = Location.Ref.make({ directory: AbsolutePath.make("/project") })
const awaited: Session.ID[] = []
const execution = Layer.mock(SessionExecution.Service, {
  awaitIdle: (sessionID) => Effect.sync(() => awaited.push(sessionID)),
})
const it = testEffect(
  AppNodeBuilder.build(
    LayerNode.group([Database.node, Bus.node, SessionProjector.node, SessionStore.node, Session.node]),
    [Project.node.replace(globalProjectNode), SessionExecution.node.replace(execution)],
  ),
)

describe("Session.wait", () => {
  it.effect("delegates to SessionExecution.awaitIdle", () =>
    Effect.gen(function* () {
      awaited.length = 0
      const sessions = yield* Session.Service
      const session = yield* sessions.create({ location })

      yield* sessions.wait(session.id)

      expect(awaited).toEqual([session.id])
    }),
  )
})
