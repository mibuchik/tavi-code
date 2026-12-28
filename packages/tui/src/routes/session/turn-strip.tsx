import type { BoxRenderable } from "@opentui/core"
import type { ModelInfo, SessionMessageInfo } from "@aperfold/client"
import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js"
import { activeTools, ToolSignal } from "./tool-signal"
import { useInteractivity } from "../../context/interactivity"
import { Keymap } from "../../context/keymap"
import { ContextBar } from "../../component/context-bar"
import { SweepText } from "../../component/sweep-text"
import { coast, intensityAt } from "../../component/tab-pulse"
import { useTheme } from "../../context/theme"
import { glow, illuminate, stagger, timing, useMotion } from "../../ui/motion"
import { contextUsage } from "../../util/session"

export function turnWindow(total: number, position: number, limit: number) {
  const count = Math.min(Math.max(0, limit), total)
  const start = Math.max(0, Math.min(position - Math.floor(count / 2), total - count))
  return { start, end: start + count }
}

interface Props {
  messages: readonly SessionMessageInfo[]
  models: readonly ModelInfo[]
  position?: string
  away: boolean
  more: boolean
  sidebar: boolean
  permission: boolean
  onJump: (id: string) => void
}

// Reuse the gutter above the input. Keep the transcript viewport the same
// height and never fetch a page of older history on hover or scroll.
export function TurnStrip(props: Props) {
  const theme = useTheme()
  const keymap = Keymap.use()
  const interactive = useInteractivity()
  const [width, setWidth] = createSignal(0)
  const [hover, setHover] = createSignal<string>()
  const [overLabel, setOverLabel] = createSignal(false)
  const turns = createMemo(() =>
    props.messages.flatMap((message, index) =>
      message.type === "user" && (message.text.trim() || message.files?.length || message.skills?.length)
        ? [{ message, index }]
        : [],
    ),
  )
  const usage = createMemo(() => contextUsage(props.messages, props.models))
  const current = createMemo(() => {
    const pos = props.position
    if (!pos) return props.away ? -1 : turns().length - 1
    const i = props.messages.findIndex((m) => m.id === pos)
    return turns().findLastIndex((turn) => turn.index <= i)
  })
  const preview = createMemo(() => {
    const id = hover()
    return id ? turns().find((turn) => turn.message.id === id) : undefined
  })
  const tools = createMemo(() => activeTools(props.messages))
  const showTurns = () => turns().length > 1 && width() >= (tools() ? 54 : 34)
  const showMeter = () =>
    !props.sidebar && !props.away && width() >= (tools() ? 92 : showTurns() ? 78 : 52) && usage()?.percent !== undefined
  const window = createMemo(() => {
    const reserve = tools() ? (width() >= 75 ? 55 : 45) : 27
    const limit = Math.min(16, Math.floor((width() - reserve - (showMeter() ? 24 : 0)) / 3))
    return turnWindow(turns().length, current(), limit)
  })
  const visible = createMemo(() => turns().slice(window().start, window().end))
  const counter = () => (current() < 0 ? "–" : current() + 1) + "/" + turns().length + (props.more ? "+" : "")
  // Keep the selected dot truthful. Only the light moves, and only across
  // the visible stretch of track, regardless of the transcript's length.
  const travel = useMotion()
  const focus = useMotion()
  const target = createMemo(() => (showTurns() ? current() : -1))
  const [origin, setOrigin] = createSignal(0)
  const [completed, setCompleted] = createSignal(false)
  function track(from: number, done = false) {
    if (target() < 0) return travel.stop()
    setOrigin(Math.max(window().start, Math.min(window().end - 1, from)))
    setCompleted(done)
    travel.play(timing.signal)
  }
  createEffect(on(target, (_, previous) => track(previous ?? 0)))
  const finished = createMemo(() => {
    const last = props.messages.at(-1)
    return last?.type === "assistant" && last.time.completed != null ? last.id : undefined
  })
  createEffect(on(finished, (id) => {
    if (id && !props.away && target() >= 0) track(target() - 2, true)
  }, { defer: true }))
  const color = () => completed() ? theme.text.feedback.success.base : theme.text.action.primary.selected
  const beam = createMemo(() => {
    const p = travel.progress()
    if (p >= 1 || p <= 0) return
    const distance = target() - origin()
    return {
      direction: Math.sign(distance) || 1,
      front: origin() + coast(p) * distance,
      power: Math.min(stagger(p, 0, 0.18), 1 - stagger(p, 0.7, 0.3)),
    }
  })
  function light(index: number) {
    const b = beam()
    return b ? intensityAt((index - b.front) * b.direction, 0, 1, 2.4) * b.power : 0
  }
  return (
    <box
      height={1}
      flexGrow={1}
      flexShrink={1}
      minWidth={0}
      flexDirection="row"
      overflow="hidden"
      onSizeChange={function (this: BoxRenderable) {
        setWidth(this.width)
      }}
    >
      <Show when={showTurns()}>
        <SweepText
          id="turns.show"
          sweep={overLabel() ? focus.progress() : travel.progress()}
          light={color()}
          fg={overLabel() ? theme.text.base : theme.text.muted}
          onMouseOver={() => {
            setOverLabel(true)
            focus.play(timing.focus)
          }}
          onMouseOut={() => setOverLabel(false)}
          onMouseUp={(event) => {
            if (interactive() && event.button === 0) keymap.dispatch("session.timeline")
          }}
          flexShrink={0}
          selectable={false}
        >
          /timeline{" "}
        </SweepText>
        <text fg={theme.text.muted} selectable={false}>
          {window().start || props.more ? "…" : " "}
        </text>
        <For each={visible()}>
          {({ message }, i) => {
            const index = () => window().start + i()
            const active = () => index() === current()
            const ink = () =>
              hover() === message.id
                ? theme.text.base
                : active()
                  ? theme.text.action.primary.selected
                  : theme.text.muted
            return (
              <text
                id={"turns." + message.id}
                fg={illuminate(ink(), active() && !completed() ? theme.text.base : color(), light(index()))}
                flexShrink={0}
                selectable={false}
                onMouseOver={() => {
                  setHover(message.id)
                  focus.play(timing.focus)
                }}
                onMouseOut={() => setHover(undefined)}
                onMouseUp={(event) => {
                  if (event.button !== 0 || !interactive()) return
                  setHover(undefined)
                  props.onJump(message.id)
                }}
              >
                {active() ? "●" : "○"}
                <span style={{ fg: illuminate(theme.border.base, color(), light(index() + 0.5)) }}>
                  {i() < visible().length - 1 ? "──" : ""}
                </span>
              </text>
            )
          }}
        </For>
        <text
          fg={illuminate(theme.text.muted, color(), glow(stagger(travel.progress(), 0.4, 0.6)))}
          flexShrink={0}
          selectable={false}
        >
          {window().end < turns().length ? "…" : " "} {counter()}
          {"  "}
        </text>
      </Show>
      <Show
        when={width() >= 24 && (!showTurns() || !preview()) && tools()}
        fallback={
          <text
            fg={preview() ? illuminate(theme.text.base, theme.text.action.primary.selected, glow(focus.progress()) * 0.45) : theme.text.base}
            wrapMode="none" truncate flexGrow={1} flexShrink={1} minWidth={0}
          >
            {showTurns() ? preview()?.message.text.replace(/\s+/g, " ").trim() || "" : ""}
          </text>
        }
      >
        {(active) => <ToolSignal tools={active()} permission={props.permission} compact={width() < 75} />}
      </Show>
      <Show when={showMeter()}>
        <ContextBar used={usage()!.percent!} />
      </Show>
    </box>
  )
}
