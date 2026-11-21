import {
  hints,
  matchShortcut,
  type KeyMods,
  type Shortcut,
} from "adwaita-gpuix/shortcuts";

export type { KeyMods, Shortcut };

export const FILE_FILTER_KEY: Shortcut = {
  id: "filter",
  kbds: [["ctrl", "/"]],
  desc: "filter",
};

export const FILE_PANEL_SHORTCUTS: Shortcut[] = [FILE_FILTER_KEY];

export const FILE_PANEL_HINTS = hints(FILE_PANEL_SHORTCUTS);

// The file panel's own chord, and no other: `ctrl+/` opens the filter panel.
// A chord the panel takes answers once, in the route that holds the keyboard.
export const filePanelTakesKey = (key: string, mods: KeyMods): boolean =>
  matchShortcut(FILE_PANEL_SHORTCUTS, key, mods)?.id === "filter";
