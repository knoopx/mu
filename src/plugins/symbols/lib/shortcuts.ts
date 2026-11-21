import {
  hints,
  matchShortcut,
  type KeyMods,
  type Shortcut,
} from "adwaita-gpuix/shortcuts";

export type { KeyMods, Shortcut };

export type SymbolsLevel = "definitions" | "file" | "references";

const REFERENCES: Shortcut = {
  id: "references",
  kbds: ["ctrl+r"],
  desc: "refs",
};

const FILE: Shortcut = { id: "file", kbds: ["ctrl+o"], desc: "file" };

const BACK: Shortcut = { id: "back", kbds: ["backspace"], desc: "back" };

const LEVEL_KEYS: Record<SymbolsLevel, readonly Shortcut[]> = {
  definitions: [REFERENCES, FILE],
  file: [REFERENCES, BACK],
  references: [BACK],
};

export const levelHints = (level: SymbolsLevel): Shortcut[] =>
  hints([...LEVEL_KEYS[level]]);

export function matchLevelKey(
  level: SymbolsLevel,
  key: string,
  mods: KeyMods,
): string {
  return matchShortcut([...LEVEL_KEYS[level]], key, mods)?.id ?? "";
}
