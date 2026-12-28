// Load before any service reads its environment. Both CLI names use a single set
// of internal flags. Explicit TAVI_* values override inherited legacy settings.
for (const name of Object.keys(process.env)) {
  if (!name.startsWith("TAVI_")) continue
  const value = process.env[name]
  if (value !== undefined) process.env["XALL_" + name.slice(5)] = value
}

// These values are single-use credentials or handoff data. The server already
// clears the internal copies after reading them. Do not leave aliases for tools.
delete process.env.TAVI_PASSWORD
delete process.env.TAVI_SERVER_PASSWORD
delete process.env.TAVI_PTY_HANDOFF
