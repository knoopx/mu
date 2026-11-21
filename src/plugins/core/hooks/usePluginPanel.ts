import { useCallback, useSyncExternalStore } from "react";
import { togglePlugin } from "../lib/plugin/panelRows";
import { pluginArming, type PluginArmState } from "../lib/plugin/store";
import type { PanelContext } from "../lib/plugin/manifest";

export interface PluginPanelApi {
  arming: PluginArmState;

  band: number | undefined;

  toggle(name: string): string;
}

export function usePluginPanel(ctx: PanelContext): PluginPanelApi {
  const arming = useSyncExternalStore(
    pluginArming.subscribe,
    pluginArming.getSnapshot,
    pluginArming.getSnapshot,
  );
  const toggle = useCallback((name: string): string => togglePlugin(name), []);

  return { arming, band: ctx.windowWidth, toggle };
}
