import { TextAttributes } from "@opentui/core"
import type { useTerminalDimensions } from "@opentui/solid"
import { createEffect, createMemo, For, on, Show, untrack } from "solid-js"
import { useConfig } from "../config"
import { useTheme, useThemes } from "../context/theme"
import { getTaviTheme } from "../theme"
import { tint } from "../theme/color"
import { glow, illuminate, timing, useMotion } from "../ui/motion"
import { coast } from "./tab-pulse"
import { SweepText } from "./sweep-text"

const letters = [
  ["████████                 ██", "▄█████▄            ██       "],
  ["   ██     ▀▀▀█▄ ██    ██ ▄▄", "██   ▀▀ ▄█▀▀█▄ ▄█▀▀██ ▄█▀▀█▄"],
  ["   ██    ▄█▀▀██  ██  ██  ██", "██   ▄▄ ██  ██ ██  ██ ██▀▀▀▀"],
  ["   ██    ▀█▄▄██   ▀██▀   ██", "▀█████▀ ▀█▄▄█▀ ▀█▄▄██ ▀█▄▄▄ "],
]
const columns = letters[0][0].length + 3 + letters[0][1].length

// Each braille cell has two columns of four dots. A pair of tapered waves
// moves during a finite sweep, so the terminal does no work while idle.
const dots = [
  [1, 2, 4, 64],
  [8, 16, 32, 128],
]
export function waveform(width: number, phase: number, mirror: boolean) {
  const rows = Array.from({ length: 4 }, () => new Uint8Array(width))
  for (let i = 0; i < width * 2; i++) {
    const x = mirror ? width * 2 - 1 - i : i
    const u = (i + 0.5) / (width * 2)
    const envelope = (0.15 + 0.85 * Math.sin(Math.PI * u)) * u ** 0.5
    const center = 7.5 + Math.sin(10 * u + phase) * 4.8 * envelope
    const radius = 0.55 + 2.5 * (1 + Math.cos(12 * u - phase)) * envelope
    const low = Math.max(0, Math.round(center - radius))
    const high = Math.min(15, Math.round(center + radius))
    for (let y = low; y <= high; y++) {
      rows[y >> 2][x >> 1] |= dots[x % 2][y % 4]
    }
  }
  return rows.map((row) => Array.from(row, (bits) => String.fromCodePoint(0x2800 + bits)).join(""))
}

export function WorkspaceMark(props: { input: number; shell: boolean; dimensions: ReturnType<typeof useTerminalDimensions> }) {
  const dimensions = props.dimensions
  const theme = useTheme()
  const themes = useThemes()
  const config = useConfig().data
  const motion = useMotion()
  const visible = createMemo(() => dimensions().height >= 11 && dimensions().width >= 16)
  createEffect(on(visible, (show) => show ? motion.play(timing.launch) : motion.stop()))
  createEffect(on([() => props.shell, themes.mode], () => {
    if (visible()) motion.play(timing.signal)
  }, { defer: true }))
  createEffect(on(() => props.input, () => {
    if (visible()) motion.play(timing.signal, "join")
  }, { defer: true }))
  const big = () => dimensions().width >= columns + 6 && dimensions().height >= 19
  const accent = () => {
    if (props.shell) return theme.text.feedback.success.base
    if (themes.mode() === "light" && themes.selected === "tavi" && themes.all().tavi === getTaviTheme())
      return theme.hue.accent[500]
    return theme.text.action.primary.selected
  }
  const light = () => props.shell ? theme.text.feedback.success.base : theme.hue.accent[100]
  // Sample only once per frame during a burst of input. A complete revolution
  // settles precisely on the same waveform the draft length originally selected.
  const phase = createMemo(() => {
    if (config.animations === false) return 0
    const progress = motion.progress()
    const input = progress === 1 ? props.input : untrack(() => props.input)
    return ((input % 32) * Math.PI) / 16 - (1 - coast(progress)) * Math.PI * 2
  })
  const width = () => {
    if (!big() && dimensions().height < 16) return 0
    return Math.min(23, Math.max(0, Math.floor((dimensions().width - (big() ? columns : 12) - 10) / 2)))
  }
  const wing = (mirror: boolean) => createMemo(() => waveform(width(), phase(), mirror))
  const left = wing(false)
  const right = wing(true)
  const rowColor = (i: number) => illuminate(
    tint(theme.background.base, accent(), [0.32, 0.76, 0.85, 0.44][i]),
    light(),
    glow(motion.progress()) * 0.28,
  )

  return (
    <Show when={visible()}>
      <Show
        when={big()}
        fallback={
          <box flexDirection="row" alignItems="center">
            <Show when={width() >= 7}>
              <box marginRight={3}>
                <For each={[0, 1, 2]}>
                  {(i) => (
                    <text selectable={false} fg={rowColor(i)}>
                      {left()[i]}
                    </text>
                  )}
                </For>
              </box>
            </Show>
            <SweepText sweep={motion.progress()} light={light()} attributes={TextAttributes.BOLD} selectable={false} fg={theme.text.base}>
              <span style={{ fg: accent() }}>{"╱╲ "}</span>Tavi <span style={{ fg: accent() }}>Code</span>
            </SweepText>
            <Show when={width() >= 7}>
              <box marginLeft={3}>
                <For each={[0, 1, 2]}>
                  {(i) => (
                    <text selectable={false} fg={rowColor(i)}>
                      {right()[i]}
                    </text>
                  )}
                </For>
              </box>
            </Show>
          </box>
        }
      >
        <For each={letters}>
          {([name, code], row) => (
            <SweepText
              sweep={motion.progress()}
              light={light()}
              skew={(1.5 - row()) * 1.6}
              radial={props.shell}
              wrapMode="none"
              selectable={false}
              fg={theme.text.base}
            >
              <Show when={width() >= 7}>
                <span style={{ fg: rowColor(row()) }}>
                  {left()[row()]}
                  {"   "}
                </span>
              </Show>
              {name}
              {"   "}
              <span style={{ fg: accent() }}>{code}</span>
              <Show when={width() >= 7}>
                <span style={{ fg: rowColor(row()) }}>
                  {"   "}
                  {right()[row()]}
                </span>
              </Show>
            </SweepText>
          )}
        </For>
      </Show>
    </Show>
  )
}
