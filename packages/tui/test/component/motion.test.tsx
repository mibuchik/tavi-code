/** @jsxImportSource @opentui/solid */
import { expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import { ManualClock } from "@opentui/core/testing"
import { testRender, useTerminalDimensions } from "@opentui/solid"
import { createSignal, type JSX } from "solid-js"
import { ConfigProvider, useConfig, type Info } from "../../src/config"
import { ThemeProvider } from "../../src/context/theme"
import { WorkspaceMark } from "../../src/component/workspace-mark"
import { ContextBar } from "../../src/component/context-bar"
import { timing } from "../../src/ui/motion"
import { emptyThemeSource } from "../fixture/fixture"
import { createTuiResolvedConfig } from "../fixture/tui-runtime"

async function mount(view: () => JSX.Element, mode: "dark" | "light" = "dark", animations = true) {
  const clock = new ManualClock()
  const config = { animations, theme: { name: "xall", mode } } satisfies Info
  let controls!: ReturnType<typeof useConfig>
  function Scene() {
    controls = useConfig()
    return view()
  }
  const app = await testRender(
    () => (
      <ConfigProvider
        config={createTuiResolvedConfig(config)}
        service={{
          get: async () => config,
          update: async (edit) => {
            edit(config)
            return config
          },
        }}
      >
        <ThemeProvider mode={mode} source={emptyThemeSource}>
          <Scene />
        </ThemeProvider>
      </ConfigProvider>
    ),
    { width: 116, height: 24, clock, maxFps: Number.POSITIVE_INFINITY },
  )
  let frames = 0
  app.renderer.on("frame", () => frames++)
  await app.renderOnce()
  return Object.assign(app, {
    clock,
    toggle: (enabled: boolean) => controls.update((draft) => (draft.animations = enabled)),
    async advance(ms: number) {
      frames = 0
      for (let elapsed = 10; elapsed <= ms; elapsed += 10) {
        clock.advance(10)
        await app.renderer.idle()
      }
      return frames
    },
    colors(row = 0) {
      return app.captureSpans().lines[row]!.spans.flatMap((span) => Array(span.width).fill(span.fg.buffer.join()))
    },
  })
}

test.each(["dark", "light"] as const)("the %s mark sweeps, coalesces input and settles without idle frames", async (mode) => {
  const [input, type] = createSignal(0)
  await using app = await mount(() => (
    <WorkspaceMark dimensions={useTerminalDimensions()} input={input()} shell={false} />
  ), mode)
  const idle = app.captureCharFrame()
  const colors = app.colors(1)
  const mark = RGBA.fromHex(mode === "light" ? "#EF4F2B" : "#91caff")
  expect(colors).toContain(mark.buffer.join())
  expect(idle).toContain("████████                 ██")
  expect(app.clock.pendingTimerCount).toBe(1)
  const frames = await app.advance(450)
  expect(frames).toBeGreaterThan(4)
  expect(frames).toBeLessThanOrEqual(10)
  expect(app.colors(1)).not.toEqual(colors)
  expect(app.captureCharFrame()).not.toBe(idle)
  await app.advance(timing.launch - 450)
  expect(app.captureCharFrame()).toBe(idle)
  expect(app.colors(1)).toEqual(colors)
  expect(app.clock.pendingTimerCount).toBe(0)
  expect(app.renderer.root.liveCount).toBe(0)
  expect(await app.advance(1000)).toBe(0)

  for (let i = 1; i <= 50; i++) {
    type(i)
    await app.advance(10)
  }
  expect(app.clock.pendingTimerCount).toBe(1)
  await app.advance(timing.signal * 2)
  expect(app.captureCharFrame()).not.toBe(idle)
  expect(await app.advance(1000)).toBe(0)
  expect(app.clock.pendingTimerCount).toBe(0)
})

test("turning animation off mid-sweep stops the shared clock and leaves a readable compact mark", async () => {
  const [input, type] = createSignal(0)
  await using app = await mount(() => <WorkspaceMark dimensions={useTerminalDimensions()} input={input()} shell={false} />)
  const initial = app.captureCharFrame()
  await app.advance(300)
  await app.toggle(false)
  type(15)
  await app.renderer.idle()
  expect(app.captureCharFrame()).toBe(initial)
  expect(app.clock.pendingTimerCount).toBe(0)
  app.resize(43, 18)
  await app.renderOnce()
  expect(app.captureCharFrame()).toContain("Tavi Code")
  expect(await app.advance(1000)).toBe(0)
  await app.toggle(true)
  type(19)
  await app.advance(200)
  expect(app.captureCharFrame()).toContain("Tavi Code")
  await app.advance(500)
  expect(app.clock.pendingTimerCount).toBe(0)
})

test("a moving gauge never delays a value or illuminates the unused cells", async () => {
  const [used, update] = createSignal(50)
  await using app = await mount(() => <ContextBar used={used()} width={10} />)
  const initial = app.colors()
  await app.advance(200)
  expect(app.colors().slice(0, 5)).not.toEqual(initial.slice(0, 5))
  expect(app.colors().slice(5, 10)).toEqual(initial.slice(5, 10))
  update(97)
  await app.renderer.idle()
  expect(app.captureCharFrame()).toContain("3% free")
  await app.advance(1000)
  expect(app.clock.pendingTimerCount).toBe(0)
})
