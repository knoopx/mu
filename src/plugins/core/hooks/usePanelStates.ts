import { useRef } from "react";
import type { PanelContext, PanelSurface } from "../lib/plugin/manifest";
import type { ComposerTarget } from "../lib/composer/mode";

const NO_STATES: ReadonlyMap<ComposerTarget, unknown> = new Map();

/**
 * Every panel's own hook runs on every paint: a panel hook is itself a hook, and
 * running one only when its panel stands would change the hook order and tear the
 * tree down. What must not move on a paint that changed nothing is the Map's
 * identity — the composer's band is built out of these states, and a new Map says
 * something changed when nothing did.
 */
export function usePanelStates(
  surfaces: readonly PanelSurface[],
  contextOf: (surface: PanelSurface) => PanelContext,
): ReadonlyMap<ComposerTarget, unknown> {
  const held = useRef<ReadonlyMap<ComposerTarget, unknown>>(NO_STATES);

  const states = new Map<ComposerTarget, unknown>();
  for (const surface of surfaces) {
    if (surface.use === undefined) continue;
    states.set(surface.target, surface.use(contextOf(surface)));
  }

  const before = held.current;
  const same =
    before.size === states.size &&
    [...states].every(([target, state]) => before.get(target) === state);
  if (same) return before;

  held.current = states;
  return states;
}
