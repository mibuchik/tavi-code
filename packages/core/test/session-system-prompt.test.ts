import { expect, test } from "bun:test"
import { SessionSystemPrompt } from "@aperfold/core/session/system-prompt"

test("renders the default system prompt instructions", () => {
  const prompt = SessionSystemPrompt.make(["edit", "read", "shell"])
  expect(prompt).toContain("You are Tavi, the coding assistant developed by Aperfold for Tavi Code.")
  expect(prompt).not.toContain("${XALL_TOOL_GUIDANCE}")
  expect(prompt).toContain("Use the edit tool for targeted changes to existing text files")
})
