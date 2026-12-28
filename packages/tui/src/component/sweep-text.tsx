import { RGBA, type OptimizedBuffer, type RenderContext, type TextOptions } from "@opentui/core"
import { extend, type JSX } from "@opentui/solid"
import { splitProps } from "solid-js"
import { MaskedTextRenderable } from "./masked-text"
import { coast, intensityAt } from "./tab-pulse"

type Sweep = {
  sweep: number
  light: RGBA
  strength?: number
  skew?: number
  radial?: boolean
  sweepWidth?: number
}

// A foreground-only mask: glyphs, cursor positions, width, links and hit targets
// stay exactly where the native text renderer put them, including wide glyphs.
class SweepTextRenderable extends MaskedTextRenderable {
  private progress = 1
  private opacityScale = 1
  private slant = 0
  private split = false
  private limit = Infinity

  constructor(ctx: RenderContext, options: TextOptions & Partial<Sweep>) {
    super(ctx, options)
    this.matrix[15] = 1
    this.light = options.light ?? RGBA.defaultForeground()
    this.strength = options.strength ?? 1
    this.skew = options.skew ?? 0
    this.radial = options.radial ?? false
    this.sweepWidth = options.sweepWidth ?? Infinity
    this.sweep = options.sweep ?? 1
  }

  set light(value: RGBA) {
    this.matrix[3] = value.r
    this.matrix[7] = value.g
    this.matrix[11] = value.b
    if (this.progress < 1) this.requestRender()
  }

  set strength(value: number) {
    this.opacityScale = value
    if (this.progress < 1) this.requestRender()
  }

  set skew(value: number) {
    this.slant = value
    if (this.progress < 1) this.requestRender()
  }

  set radial(value: boolean) {
    this.split = value
    if (this.progress < 1) this.requestRender()
  }

  set sweepWidth(value: number) {
    this.limit = value
    if (this.progress < 1) this.requestRender()
  }

  set sweep(value: number) {
    if (this.progress === value) return
    this.progress = value
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer) {
    if (this.progress >= 1 || this.progress <= 0) return super.renderSelf(buffer)
    if (!this.visible || this.isDestroyed || !(this.width > 0 && this.height > 0)) return
    this.renderMasked(buffer, 0, (length) => {
      const end = Math.min(this.limit, length)
      const width = this.split ? end / 2 : end
      const head = Math.max(2, width * 0.12)
      const tail = head * 2.1
      const front = coast(this.progress) * (width + head + tail) - head + this.slant
      return (x) => {
        if (x >= end) return 0
        const at = this.split ? Math.abs((end - 1) / 2 - x) : x
        return this.opacityScale * intensityAt(at, front, head, tail)
      }
    })
  }
}

extend({ sweep_text: SweepTextRenderable })

declare module "@opentui/solid" {
  interface OpenTUIComponents {
    sweep_text: typeof SweepTextRenderable
  }
}

export function SweepText(props: Omit<JSX.IntrinsicElements["text"], "ref"> & Sweep) {
  const [motion, text] = splitProps(props, ["sweep", "light", "strength", "skew", "radial", "sweepWidth"])
  return (
    <sweep_text
      {...text}
      sweep={motion.sweep}
      light={motion.light}
      strength={motion.strength ?? 1}
      skew={motion.skew ?? 0}
      radial={motion.radial ?? false}
      sweepWidth={motion.sweepWidth ?? Infinity}
    />
  )
}
