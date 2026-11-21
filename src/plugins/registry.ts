// The app's plugin set: the plugins written into this build, plus the plugin
// folders found beside mu's settings and inside the project. Only armed plugins
// are fetched, so a switched-off plugin's code is never read and never run, and
// a plugin folder that could not be taken is named by the panel listing plugins.
import { createPluginHost } from "./core/lib/plugin/host";
import { pluginArming } from "./core/lib/plugin/store";
import { loadPlugins, type PluginOrigin } from "./roster";
import type { PluginRosterEntry } from "./roster";
import type { RefusedPlugin } from "./discover";

export type { PluginOrigin };

const taken = await loadPlugins((name) => pluginArming.isOn(name));

export const PLUGINS: readonly PluginRosterEntry[] = taken.entries;

// Plugin folders the app could not take, each with the reason it was refused.
export const REFUSED_PLUGINS: readonly RefusedPlugin[] = taken.refused;

export const HOST = createPluginHost(taken.registrations, {
  disarmed: taken.switchedOff,
});
