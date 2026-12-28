import type { SessionMessageAssistantTool, SessionMessageInfo } from "@aperfold/client"
import { createEffect, createMemo, createSignal, on, onCleanup } from "solid-js"
import { SweepText } from "../../component/sweep-text"
import { useTheme } from "../../context/theme"
import { glow, illuminate, stagger, timing, useMotion } from "../../ui/motion"
import { canonicalToolName } from "../../util/tool-display"

// The summary is also visible with collapsed tools. Never echo command lines,
// tool arguments, remote output, or the partial JSON of a streaming call here.
export function activeTools(messages: readonly SessionMessageInfo[]) {
  const last = messages.findLast((message) => message.type === "assistant")
  if (last?.type !== "assistant" || last.time.completed != null) return
  const calls = last.content.filter(
    (part): part is SessionMessageAssistantTool =>
      part.type === "tool" && (part.state.status === "running" || part.state.status === "streaming"),
  )
  const main = calls.find((call) => call.state.status === "running") ?? calls[0]
  if (!main) return
  return {
    name:
      canonicalToolName(main.name)
        .replace(/[^\p{L}\p{N}_\-./:]/gu, "")
        .slice(0, 60) || "tool",
    streaming: main.state.status === "streaming",
    start: main.time.ran ?? main.time.created,
    count: calls.length,
  }
}

export function toolDuration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  if (seconds < 60) return seconds + "s"
  if (seconds >= 3600) return Math.floor(seconds / 3600) + "h " + (Math.floor(seconds / 60) % 60) + "m"
  return Math.floor(seconds / 60) + "m " + (seconds % 60) + "s"
}

export function ToolSignal(props: {
  tools: NonNullable<ReturnType<typeof activeTools>>
  permission: boolean
  compact: boolean
}) {
  const theme = useTheme()
  const [now, setNow] = createSignal(Date.now())
  const timer = setInterval(() => setNow(Date.now()), 1000)
  onCleanup(() => clearInterval(timer))
  const clock = createMemo(() => toolDuration(now() - props.tools.start))
  const state = () => (props.permission ? "Approval" : props.tools.streaming ? "Preparing" : "Running")
  const ink = () => (props.permission ? theme.text.feedback.warning.base : theme.text.action.primary.selected)
  const signal = useMotion(timing.signal)
  // Streaming updates often replace the tool object without a status change.
  const status = createMemo(() => [state(), props.tools.name, props.tools.start, props.tools.count].join("|"))
  createEffect(on(status, () => signal.play(timing.signal, "join"), { defer: true }))
  return (
    <box id="turns.tools" flexDirection="row" flexGrow={1} flexShrink={1} minWidth={0} overflow="hidden">
      <SweepText
        sweep={stagger(signal.progress(), 0, 0.6)}
        light={theme.text.base}
        strength={0.76}
        fg={ink()}
        flexShrink={0}
        selectable={false}
      >
        {props.permission ? "◇ " : props.tools.streaming ? "⋯ " : "▶ "}
        {props.compact ? "" : state() + " "}
      </SweepText>
      <SweepText
        sweep={stagger(signal.progress(), 0.22, 0.78)}
        light={ink()}
        fg={theme.text.base}
        wrapMode="none"
        truncate
        flexShrink={1}
        minWidth={0}
        selectable={false}
      >
        {props.tools.name}
      </SweepText>
      <text
        fg={illuminate(theme.text.muted, theme.text.base, glow(stagger(signal.progress(), 0.6, 0.4)) * 0.55)}
        flexShrink={0}
        selectable={false}
      >
        {props.tools.count > 1 ? " +" + (props.tools.count - 1) : ""} · {clock()}
        {"  "}
      </text>
    </box>
  )
}
