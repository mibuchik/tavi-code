import { expect, test } from "bun:test"
import type { SessionMessageAssistant } from "@aperfold/client"
import { activeTools, toolDuration } from "../src/routes/session/tool-signal"
import { contextBar } from "../src/component/context-bar"
import { takeDraft } from "../src/component/prompt/draft-stash"
import { waveform } from "../src/component/workspace-mark"
import { turnWindow } from "../src/routes/session/turn-strip"
import { createAppFixture } from "./fixture/app"
import { agent, model, session } from "./fixture/local"
import { directory, json } from "./fixture/tui-client"

test("waveform is cell-bounded in small terminals and shifts when typing", () => {
  for (const width of [0, 1, 4, 8, 23]) {
    for (const line of waveform(width, 0, true)) {
      expect(line).toHaveLength(width)
      expect(line).toMatch(/^[\u2800-\u28ff]*$/)
    }
  }
  expect(waveform(19, 0, false)).not.toEqual(waveform(19, 1, false))
})

test("timeline windows stay within the loaded prompts", () => {
  expect(turnWindow(0, -1, 10)).toEqual({ start: 0, end: 0 })
  expect(turnWindow(2, 0, 10)).toEqual({ start: 0, end: 2 })
  expect(turnWindow(90, 40, 9)).toEqual({ start: 36, end: 45 })
  expect(turnWindow(90, 89, 9)).toEqual({ start: 81, end: 90 })
  expect(contextBar(120, 10).free).toBe(0)
  expect(contextBar(0, 10).filled).toHaveLength(10)
  expect(contextBar(23, 10).rest).toHaveLength(2)
})

const work: SessionMessageAssistant = {
  id: "active-call",
  type: "assistant",
  agent: "build",
  model: { id: "fixture", providerID: "fixture" },
  time: { created: 500 },
  content: [
    {
      type: "tool",
      id: "a",
      name: "read",
      state: { status: "streaming", input: "partial data" },
      time: { created: 510 },
    },
    {
      type: "tool",
      id: "b",
      name: "bash",
      state: { status: "running", input: { command: "private arguments" }, metadata: {} },
      time: { created: 520, ran: 530 },
    },
  ],
}
test("activity focuses running tools without repeating private input or old turns", () => {
  expect(activeTools([])).toBeUndefined()
  expect(activeTools([work])).toEqual({ name: "shell", streaming: false, start: 530, count: 2 })
  expect(activeTools([{ ...work, content: work.content.slice(0, 1) }])).toEqual({
    name: "read",
    streaming: true,
    start: 510,
    count: 1,
  })
  expect(activeTools([work, { ...work, time: { created: 540, completed: 600 } }])).toBeUndefined()
  expect(activeTools([{ ...work, time: { created: 0, completed: 0 } }])).toBeUndefined()
  expect(toolDuration(-20)).toBe("0s")
  expect(toolDuration(4999)).toBe("4s")
  expect(toolDuration(61088)).toBe("1m 1s")
  expect(toolDuration(3660000)).toBe("1h 1m")
})

type Setup = Awaited<ReturnType<typeof createAppFixture>>
function find(setup: Setup, id: string) {
  const node = setup.renderer.root.findDescendantById(id)
  if (!node) throw new Error(id + "\n" + setup.captureCharFrame())
  return node
}
async function click(setup: Setup, id: string) {
  const node = find(setup, id)
  await setup.mockMouse.click(node.x, node.y)
}

test("a tiny terminal keeps the whole prompt hint and expands it on resize", async () => {
  takeDraft(undefined)
  await using setup = await createAppFixture({
    width: 23,
    height: 12,
    config: { animations: false, theme: { name: "tavi", mode: "dark" } },
  })
  await setup.ready
  const tiny = await setup.waitForFrame((frame) => frame.includes("What next?"))
  expect(tiny).not.toContain("What should")
  setup.resize(54, 19)
  const full = await setup.waitForFrame((frame) => frame.includes("What should we build?"))
  expect(full).toContain("@ files")
})

test("the Home light switch preserves the current draft and survives a compact resize", async () => {
  takeDraft(undefined)
  await using setup = await createAppFixture({
    width: 100,
    height: 30,
    config: { animations: false, theme: { name: "tavi", mode: "dark" } },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("light mode") && frame.includes("/models"))
  await setup.mockInput.typeText("keep this draft")
  await click(setup, "home.appearance")
  await setup.waitForFrame((frame) => frame.includes("dark mode") && frame.includes("keep this draft"))
  expect(setup.config().theme?.mode).toBe("light")
  setup.resize(36, 16)
  const narrow = await setup.waitForFrame((frame) => frame.includes("Tavi Code") && frame.includes("keep this draft"))
  expect(narrow).not.toContain("dark mode")
  expect(narrow).not.toContain("/models")
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("keep this draft")
  setup.resize(88, 24)
  await setup.waitForFrame((frame) => frame.includes("dark mode") && frame.includes("keep this draft"))
})

test("turns jump within a session without replacing the draft", async () => {
  const id = "ses_strip"
  const room = session(id)
  const history = Array.from({ length: 20 }, (_, i) => ({
    id: "step-" + i,
    type: "user",
    text: "Prompt number " + i,
    time: { created: i },
  }))
  await using setup = await createAppFixture({
    width: 100,
    height: 24,
    args: { sessionID: id },
    fetch(url) {
      const location = { directory }
      if (url.pathname === "/api/session") return json({ data: [room], cursor: {} })
      if (url.pathname === "/api/agent") return json({ location, data: [agent("build")] })
      if (url.pathname === "/api/model") return json({ location, data: [model("Thread 1")] })
      if (url.pathname === "/api/session/" + id) return json({ data: room })
      if (url.pathname.endsWith("/message")) return json({ data: history.toReversed(), cursor: {} })
      if (url.pathname.endsWith("/inbox")) return json({ data: [] })
    },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("20/20") && frame.includes("Prompt number 19"))
  await setup.mockInput.typeText("my changes")
  const earlier = find(setup, "turns.step-7")
  await setup.mockMouse.moveTo(earlier.x, earlier.y)
  await setup.waitForFrame((frame) => frame.includes("Prompt number 7"))
  await click(setup, "turns.step-7")
  await setup.waitForFrame((frame) => frame.includes("8/20") && frame.includes("Jump to latest"))
  expect(setup.captureCharFrame()).toContain("Prompt number 7")
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("my changes")
  await click(setup, "session-jump-to-latest")
  await setup.waitForFrame((frame) => frame.includes("20/20") && frame.includes("Prompt number 19"))
  await click(setup, "turns.show")
  await setup.waitForFrame((frame) => frame.includes("Timeline"))
  setup.mockInput.pressEscape()
  await setup.waitForFrame((frame) => !frame.includes("Timeline") && frame.includes("my changes"))
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("my changes")
})

test("the same row keeps live tool activity visible in a narrow terminal", async () => {
  const id = "ses_tools"
  const room = session(id)
  const history = [
    { type: "user", id: "request", time: { created: 0 }, text: "Inspect the build" },
    {
      ...work,
      content: work.content.map((part) => ({ ...part, time: { created: Date.now() - 1000 } })),
    },
  ]
  await using setup = await createAppFixture({
    width: 106,
    height: 25,
    args: { sessionID: id },
    fetch(url) {
      const location = { directory }
      if (url.pathname === "/api/session") return json({ data: [room], cursor: {} })
      if (url.pathname === "/api/agent") return json({ location, data: [agent("build")] })
      if (url.pathname === "/api/model") return json({ location, data: [model("Thread 1")] })
      if (url.pathname === "/api/session/" + id) return json({ data: room })
      if (url.pathname.endsWith("/message")) return json({ data: history.toReversed(), cursor: {} })
      if (url.pathname.endsWith("/inbox")) return json({ data: [] })
    },
  })
  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("Running shell +1"))
  const line = find(setup, "turns.tools")
  expect(line.height).toBe(1)
  await setup.mockInput.typeText("next step")
  setup.resize(52, 22)
  const frame = await setup.waitForFrame((frame) => frame.includes("▶ shell +1"))
  expect(frame.split("\n").find((s) => s.includes("▶ shell"))).not.toContain("private")
  expect(find(setup, "turns.tools").height).toBe(1)
  expect(setup.renderer.currentFocusedEditor?.plainText).toBe("next step")
})
