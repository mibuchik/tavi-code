import { expect, test } from "bun:test"
import { selectTheme, selectThemeMode, supportsThemeMode, themeModes } from "@aperfold/theme/tui"
import { getTaviTheme } from "../../../src/theme"

test("selects complete light and dark themes independently", () => {
  const light = selectTheme(getTaviTheme(), "light")
  const dark = selectTheme(getTaviTheme(), "dark")
  expect(selectTheme(getTaviTheme())).toEqual(light)
  expect(light.hue).toEqual(getTaviTheme().light.hue)
  expect(dark.text).toEqual(getTaviTheme().base.text)
  expect(dark.hue).toEqual(getTaviTheme().dark.hue)
  expect(selectThemeMode(getTaviTheme(), "dark")).toEqual({ theme: dark, mode: "dark" })
})

test("selects the available mode when the requested mode is missing", () => {
  const lightOnly = { base: getTaviTheme().base, light: getTaviTheme().light } as const
  const darkOnly = { base: getTaviTheme().base, dark: getTaviTheme().dark } as const

  expect(themeModes(lightOnly)).toEqual(["light"])
  expect(themeModes(darkOnly)).toEqual(["dark"])
  expect(supportsThemeMode(lightOnly, "light")).toBeTrue()
  expect(supportsThemeMode(lightOnly, "dark")).toBeFalse()
  expect(selectThemeMode(lightOnly, "dark")).toEqual({ theme: selectTheme(getTaviTheme(), "light"), mode: "light" })
  expect(selectThemeMode(darkOnly, "light")).toEqual({ theme: selectTheme(getTaviTheme(), "dark"), mode: "dark" })
})
