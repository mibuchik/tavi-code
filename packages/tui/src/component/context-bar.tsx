import { createEffect, createMemo, on } from "solid-js"
import { useTheme } from "../context/theme"
import { glow, illuminate, timing, useMotion } from "../ui/motion"
import { SweepText } from "./sweep-text"

export function contextBar(used: number, width: number) {
  const percent = Math.min(100, Math.max(0, used))
  const fill = Math.round(((100 - percent) / 100) * width)
  return { free: 100 - percent, filled: "▪".repeat(fill), rest: "▪".repeat(width - fill) }
}

export function ContextBar(props: { used: number; width?: number }) {
  const theme = useTheme()
  const motion = useMotion(timing.signal)
  const state = createMemo(() => contextBar(props.used, props.width ?? 10))
  createEffect(on(() => props.used, () => motion.play(timing.focus, "join"), { defer: true }))
  const ink = () =>
    props.used >= 95
      ? theme.text.feedback.error.base
      : props.used >= 80
        ? theme.text.feedback.warning.base
        : theme.text.action.primary.selected
  return (
    <SweepText
      sweep={motion.progress()}
      sweepWidth={state().filled.length}
      light={theme.text.base}
      strength={0.72}
      fg={illuminate(theme.text.muted, ink(), glow(motion.progress()) * 0.7)}
      wrapMode="none"
      flexShrink={0}
      selectable={false}
    >
      <span style={{ fg: ink() }}>{state().filled}</span>
      <span style={{ fg: theme.border.base }}>{state().rest}</span> {state().free}% free
    </SweepText>
  )
}
