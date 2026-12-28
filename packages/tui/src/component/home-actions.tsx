import type { useTerminalDimensions } from "@opentui/solid"
import { createMemo, createSignal, For, Show } from "solid-js"
import { Keymap } from "../context/keymap"
import { useTheme, useThemes } from "../context/theme"
import { useInteractivity } from "../context/interactivity"
import { stagger, timing, useMotion } from "../ui/motion"
import { SweepText } from "./sweep-text"

export function HomeActions(props: { dimensions: ReturnType<typeof useTerminalDimensions> }) {
  const theme = useTheme()
  const themes = useThemes()
  const dimensions = props.dimensions
  const interactive = useInteractivity()
  const keymap = Keymap.use()
  const commands = Keymap.useCommands()
  const marketplace = createMemo(() => {
    if (dimensions().width < 80) return false
    const command = commands().find((item) => item.id === "plugins.marketplace")
    if (!command) return false
    return typeof command.enabled === "function" ? command.enabled() : command.enabled !== false
  })
  const [hovered, setHovered] = createSignal("")
  const entrance = useMotion(timing.launch)
  const focus = useMotion()
  const over = (name: string) => {
    setHovered(name)
    focus.play(timing.focus)
  }
  const sweep = (name: string, index: number) =>
    hovered() === name ? focus.progress() : stagger(entrance.progress(), 0.33 + index * 0.08, 0.34)
  const wide = () => dimensions().width >= 62
  const toggle = () => (themes.mode() === "dark" ? "light" : "dark")
  const actions = [
    { name: "session.list", glyph: "↶", label: "/sessions", color: () => theme.text.action.primary.selected },
    { name: "model.list", glyph: "◇", label: "/models", color: () => theme.text.feedback.success.base },
    { name: "theme.switch", glyph: "◈", label: "/themes", color: () => theme.syntax.keyword },
  ]
  const market = {
    name: "plugins.marketplace",
    glyph: "◫",
    label: "/marketplace",
    color: () => theme.text.feedback.info.base,
  }
  const foreground = (name: string) => (hovered() === name ? theme.text.base : theme.text.muted)

  return (
    <box flexDirection="row" gap={wide() ? 4 : 2} marginTop={dimensions().height >= 24 ? 2 : 1} flexShrink={0}>
      <For each={marketplace() ? [...actions, market] : actions}>
        {(item, i) => (
          <SweepText
            id={"home." + item.name}
            light={item.color()}
            sweep={sweep(item.name, i())}
            fg={foreground(item.name)}
            onMouseOver={() => over(item.name)}
            onMouseOut={() => setHovered("")}
            onMouseUp={(event) => {
              if (event.button === 0 && interactive()) keymap.dispatch(item.name)
            }}
          >
            <span style={{ fg: item.color() }}>{item.glyph} </span>
            {item.label}
          </SweepText>
        )}
      </For>
      <Show when={wide() && themes.supports(toggle())}>
        <SweepText
          id="home.appearance"
          sweep={sweep("mode", marketplace() ? 4 : 3)}
          light={theme.text.feedback.warning.base}
          strength={0.68}
          fg={foreground("mode")}
          onMouseOver={() => over("mode")}
          onMouseOut={() => setHovered("")}
          onMouseUp={(event) => {
            if (event.button === 0 && interactive()) keymap.dispatch("theme.switch_mode")
          }}
        >
          <span style={{ fg: theme.text.feedback.warning.base }}>{toggle() === "light" ? "☼ " : "◐ "}</span>
          {toggle()} mode
        </SweepText>
      </Show>
    </box>
  )
}
