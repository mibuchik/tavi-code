import { expect, test } from "bun:test"
import { modelRows } from "../src/commands/handlers/models"

const inventory = [
  { providerID: "ollama", id: "xallmi-lem:latest" },
  { providerID: "xall-api", id: "thread-1" },
  { providerID: "xall-turbo", id: "xallbi-ion" },
  { providerID: "ollama", id: "xallmi-old:latest" },
  { providerID: "xall-api", id: "xallbi-old" },
  { providerID: "xall-turbo", id: "xall-auto-old" },
  { providerID: "remote", id: "xallbi-old" },
]

test("models keeps IDs scriptable when piped and adds readable names only in terminals", () => {
  expect(modelRows(inventory, false)).toEqual([
    "ollama/xallmi-lem:latest",
    "remote/xallbi-old",
    "xall-api/thread-1",
    "xall-turbo/xallbi-ion",
  ])
  expect(modelRows(inventory, true)).toEqual([
    "ollama/xallmi-lem:latest\tFimno 1",
    "remote/xallbi-old",
    "xall-api/thread-1\tThread 1",
    "xall-turbo/xallbi-ion\tDabl 1",
  ])
})

test("models recognizes tagged and aliased Tavi IDs but preserves unrelated transport values", () => {
  const models = [
    { providerID: "xall", id: "Dabl 1#high" },
    { providerID: "xall", id: "private", modelID: "xallbi-nam:latest" },
    { providerID: "xall", id: "xallbi-old", modelID: "other" },
    { providerID: "ollama", id: "old" },
    { providerID: "xall", id: "xallmi-old", type: "image" },
  ]
  expect(modelRows(models, true)).toEqual([
    "ollama/old",
    "xall/Dabl 1#high\tDabl 1",
    "xall/private\tThread 1",
    "xall/xallbi-old",
    "xall/xallmi-old",
  ])
})

test("Tavi providers expose named aliases and preserve transport IDs", () => {
  const current = [
    { providerID: "tavi-turbo", id: "xallbi-nam:latest" },
    { providerID: "tavi-api", id: "dabl-1#high" },
    { providerID: "tavi-api", id: "fimno-1" },
    { providerID: "tavi-api", id: "tavi-auto" },
  ]
  expect(modelRows(current, true)).toEqual([
    "tavi-api/dabl-1#high\tDabl 1",
    "tavi-api/fimno-1\tFimno 1",
    "tavi-api/tavi-auto",
    "tavi-turbo/xallbi-nam:latest\tThread 1",
  ])
})
