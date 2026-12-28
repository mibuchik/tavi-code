import type { RGBA } from "@opentui/core"
import { useRenderer } from "@opentui/solid"
import { createEffect, createSignal, on, onCleanup, onMount, untrack, type Accessor } from "solid-js"
import { useConfig } from "../config"
import { clamp, smootherstep } from "../component/tab-pulse"
import { tint } from "../theme/color"
import type { ComponentTheme } from "../theme/component"

// Milliseconds. Even the fastest response has four distinct frames on the terminal clock.
export const timing = { touch: 200, focus: 350, signal: 550, launch: 1050 }

export function stagger(progress: number, start: number, length: number) {
  return clamp((progress - start) / length)
}

export function glow(progress: number) {
  return progress < 0.25 ? smootherstep(progress * 4) : smootherstep((1 - progress) / 0.75)
}

export function illuminate(base: RGBA, light: RGBA, amount: number) {
  return amount > 0 ? tint(base, light, clamp(amount)) : base
}

// One clock subscription per menu, regardless of the number of options.
// Only the active row reads this accessor. Custom and destructive rows keep
// their own colors and focus is fully visible from the very first frame.
export function useSelectionPulse(theme: ComponentTheme, position: Accessor<number | undefined>) {
  const motion = useMotion()
  createEffect(on(position, (index) => {
    if (index === undefined) return motion.stop()
    motion.play(timing.touch, "join")
  }))
  return () => illuminate(theme.background.action.primary.focused, theme.text.base, glow(motion.progress()) * 0.16)
}

/** A bounded, event-driven playhead on the renderer's shared clock. Progress 1 is
 * the exact resting frame. Rapid typing can request one follow-up pass, never a
 * queue of missed keystrokes or a restart that pins the light to the first cell. */
export function useMotion(entrance?: number) {
  const renderer = useRenderer()
  const config = useConfig().data
  const [progress, setProgress] = createSignal(1)
  let cancel: (() => void) | undefined
  let elapsed = 0
  let duration = 0
  let next = 0

  function stop() {
    cancel?.()
    cancel = undefined
    next = 0
    setProgress(1)
  }

  function tick(delta: number) {
    elapsed += delta
    if (elapsed >= duration) {
      if (!next || elapsed >= duration + next) return stop()
      elapsed -= duration
      duration = next
      next = 0
    }
    setProgress(elapsed / duration)
  }

  function play(ms: number, mode: "restart" | "join" = "restart") {
    if (untrack(() => config.animations === false) || renderer.isDestroyed) return
    if (mode === "join" && cancel) {
      if (elapsed >= duration / 2) next = ms
      return
    }
    elapsed = 0
    duration = ms
    next = 0
    cancel ??= renderer.onAnimationTick(20, tick)
    setProgress(0)
  }

  createEffect(() => {
    if (config.animations === false) stop()
  })
  if (entrance) onMount(() => play(entrance))
  onCleanup(() => cancel?.())
  return { progress, play, stop }
}
