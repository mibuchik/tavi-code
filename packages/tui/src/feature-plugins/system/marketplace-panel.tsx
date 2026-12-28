import { type ScrollBoxRenderable, TextAttributes } from "@opentui/core"
import { useTerminalDimensions } from "@opentui/solid"
import { printable, type ReviewSection } from "@aperfold/util/marketplace"
import { For, Show } from "solid-js"
import { Keymap } from "../../context/keymap"
import { useTheme } from "../../context/theme"
import { SweepText } from "../../component/sweep-text"
import { DialogHeader, DialogLayout } from "../../ui/dialog"
import { glow, illuminate, stagger, timing, useMotion } from "../../ui/motion"

type Action = { title: string; key: string; run: () => void }

export function MarketplacePanel(props: {
  title: string
  sections: ReviewSection[]
  back: () => void
  actions?: Action[]
  confirm?: boolean
}) {
  const theme = useTheme().surface("dialog")
  const entrance = useMotion(timing.signal)
  const dimensions = useTerminalDimensions()
  const height = () => Math.max(3, Math.min(30, dimensions().height - 10))
  let scroll: ScrollBoxRenderable | undefined

  Keymap.createLayer(() => ({
    mode: "modal",
    priority: 1,
    commands: [
      { bind: "escape", title: "Back", group: "Marketplace", run: props.back },
      { bind: "up", title: "Scroll up", group: "Marketplace", run: () => scroll?.scrollBy(-1) },
      { bind: "down", title: "Scroll down", group: "Marketplace", run: () => scroll?.scrollBy(1) },
      { bind: "pageup", title: "Previous page", group: "Marketplace", run: () => scroll?.scrollBy(1 - height()) },
      { bind: "pagedown", title: "Next page", group: "Marketplace", run: () => scroll?.scrollBy(height() - 1) },
      { bind: "home", title: "First line", group: "Marketplace", run: () => scroll?.scrollTo(0) },
      { bind: "end", title: "Last line", group: "Marketplace", run: () => scroll?.scrollTo(Infinity) },
      ...(props.actions ?? []).map((action) => ({
        bind: action.key,
        title: action.title,
        group: "Marketplace",
        run: action.run,
      })),
    ],
  }))

  return (
    <DialogLayout
      header={
        <DialogHeader
          gap={1}
          titleView={
            <SweepText
              sweep={entrance.progress()}
              light={props.confirm ? theme.text.base : theme.text.action.primary.selected}
              strength={props.confirm ? 0.45 : 0.9}
              fg={props.confirm ? theme.text.feedback.warning.base : theme.text.base}
              attributes={TextAttributes.BOLD}
              flexGrow={1}
              minWidth={0}
              wrapMode="none"
              truncate
            >
              {props.title}
            </SweepText>
          }
          onClose={props.back}
        />
      }
      footer={{
        actions: {
          secondary: props.confirm
            ? [{ title: "cancel", key: "esc", onTrigger: props.back }]
            : dimensions().width >= 56
              ? [{ title: "scroll", key: "↑↓" }]
              : [],
          primary: (props.actions ?? []).map((action) => ({
            title: action.title,
            key: action.key === "return" ? "enter" : action.key,
            onTrigger: action.run,
          })),
        },
      }}
    >
      <scrollbox ref={(element) => (scroll = element)} maxHeight={height()} contentOptions={{ gap: 1 }}>
        <For each={props.sections}>
          {(section, i) => (
            <box flexShrink={0}>
              <Show when={section.label}>
                <text
                  attributes={TextAttributes.BOLD}
                  fg={
                    section.warning
                      ? theme.text.feedback.warning.base
                      : illuminate(
                          theme.text.feedback.info.base,
                          theme.text.base,
                          i() < 4 ? glow(stagger(entrance.progress(), 0.14 + i() * 0.14, 0.44)) * 0.65 : 0,
                        )
                  }
                >
                  {section.label}
                </text>
              </Show>
              <text fg={theme.text.base} wrapMode="word">
                {printable(section.lines.join("\n"))}
              </text>
            </box>
          )}
        </For>
      </scrollbox>
    </DialogLayout>
  )
}
