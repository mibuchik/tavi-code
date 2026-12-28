import { Xall } from "@aperfold/client"
import { Service } from "@aperfold/client/effect/service"
import { taviModel, type TaviModelRef } from "@aperfold/util/tavi-model"
import { Effect } from "effect"
import { EOL } from "node:os"
import { Commands } from "../commands"
import { Runtime } from "../../framework/runtime"
import { ServerConnection } from "../../services/server-connection"
import { waitForPlugins } from "../../services/plugin-startup"

export function modelRows(models: readonly TaviModelRef[], terminal: boolean) {
  return models
    .flatMap((model) => {
      const overlay = taviModel(model)
      if (overlay === null) return []
      const id = `${model.providerID}/${model.id}`
      return [terminal && overlay?.name ? `${id}\t${overlay.name}` : id]
    })
    .toSorted((a, b) => a.localeCompare(b))
}

export default Runtime.handler(
  Commands.commands.models,
  Effect.fn("cli.models")(function* () {
    const server = yield* ServerConnection.resolve()
    const client = Xall.make({
      baseUrl: server.endpoint.url,
      headers: Service.headers(server.endpoint),
    })
    yield* waitForPlugins(client, process.cwd())
    const response = yield* Effect.promise(() => client.model.list({ location: { directory: process.cwd() } }))
    const models = modelRows(response.data, process.stdout.isTTY)
    if (models.length > 0) process.stdout.write(models.join(EOL) + EOL)
  }),
)
