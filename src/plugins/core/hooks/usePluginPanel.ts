import { useCallback, useMemo, useSyncExternalStore } from "react";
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

  // One object for one panel state, as usePanelStates holds its map by. See
  // useShellPanel: a fresh one here rebuilds the band on every paint.
  const band = ctx.windowWidth;

  return useMemo(() => ({ arming, band, toggle }), [arming, band, toggle]);
}
