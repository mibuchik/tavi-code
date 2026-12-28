import { ensurePluginRuntime, provides } from "@aperfold/plugin/runtime"
import { Plugin, PluginContextProvider, usePlugin } from "@aperfold/plugin/tui"
import { ensureRuntimePluginSupport } from "@opentui/solid/runtime-plugin-support/configure"

ensurePluginRuntime()
ensureRuntimePluginSupport({
  additional: {
    "@aperfold/plugin/tui": { Plugin, PluginContextProvider, usePlugin },
  },
  preserve: provides,
})
