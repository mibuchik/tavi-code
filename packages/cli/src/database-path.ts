import path from "node:path"
import { XALL_CHANNEL } from "./version"

export function databasePath(data: string) {
  const prefix = path.basename(data) === "xall" ? "xall" : "tavi"
  const filename =
    process.env.XALL_DB ??
    (["latest", "dev", "beta", "next", "prod"].includes(XALL_CHANNEL) ||
    process.env.XALL_DISABLE_CHANNEL_DB === "1" ||
    process.env.XALL_DISABLE_CHANNEL_DB === "true"
      ? `${prefix}.db`
      : `${prefix}-${XALL_CHANNEL.replace(/[^a-zA-Z0-9._-]/g, "-")}.db`)
  return filename === ":memory:" ? filename : path.resolve(data, filename)
}
