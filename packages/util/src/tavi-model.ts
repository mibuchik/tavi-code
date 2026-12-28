const active = {
  nam: "Thread 1",
  ion: "Dabl 1",
  lem: "Fimno 1",
} as const

type Family = keyof typeof active

const fullIDs = new Map<string, Family>([
  ["xallbi-nam", "nam"],
  ["xallbi-ion", "ion"],
  ["xallmi-lem", "lem"],
])

const aliases = new Map<string, Family>([
  ["nam", "nam"],
  ["ion", "ion"],
  ["lem", "lem"],
  ["thread-1", "nam"],
  ["dabl-1", "ion"],
  ["fimno-1", "lem"],
])

export interface TaviModelRef {
  readonly providerID: string
  readonly id: string
  readonly modelID?: string
  readonly type?: string
}

// null excludes an unknown in-house ID. undefined leaves other providers and custom models alone.
export function taviModel(model: TaviModelRef) {
  if (model.type !== undefined && model.type !== "chat") return
  const own = ["tavi", "tavi-api", "tavi-turbo", "xall", "xall-turbo", "xall-api"].includes(model.providerID)
  if (!own && model.providerID !== "ollama") return
  const id = /^([\w-]+(?: 1)?)(?::[\w.-]+)?(?:#[\w-]+)?$/.exec((model.modelID ?? model.id).toLowerCase())?.[1]
  if (!id) return
  const family = fullIDs.get(id) ?? (own ? aliases.get(id.replace(" ", "-")) : undefined)
  if (family) return { family, name: active[family] }
  if (/^xall(?:bi|mi)-[a-z]{3}$/.test(id)) return null
  if (own && (/^[a-z]{3}$/.test(id) || /^(?:tavi|xall)-auto-/.test(id))) return null
}
