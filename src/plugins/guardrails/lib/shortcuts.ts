import {
  hints,
  matchShortcut,
  type KeyMods,
  type Shortcut,
} from "adwaita-gpuix/shortcuts";

export type { KeyMods, Shortcut };

export type GuardrailsLevel = "domains" | "rules";

export const DESCEND_WORD = "rules";

export type GuardrailsHalf = "rules" | "revisions";

const DESCEND: Shortcut = { id: "descend", kbds: ["tab"], desc: DESCEND_WORD };

const BACK: Shortcut = { id: "back", kbds: ["backspace"], desc: "back" };

const FOCUS_REVISIONS: Shortcut = {
  id: "focus-revisions",
  kbds: ["tab"],
  desc: "revisions",
};

const FOCUS_RULES: Shortcut = {
  id: "focus-rules",
  kbds: ["tab"],
  desc: "rules",
};

export const DOMAIN_SHORTCUTS: readonly Shortcut[] = [DESCEND];

export const RULES_SHORTCUTS: readonly Shortcut[] = [FOCUS_REVISIONS, BACK];

export const REVISIONS_SHORTCUTS: readonly Shortcut[] = [FOCUS_RULES, BACK];

export const DOMAIN_HINTS: Shortcut[] = hints([...DOMAIN_SHORTCUTS]);

export const RULES_HINTS: Shortcut[] = hints([...RULES_SHORTCUTS]);

export const REVISIONS_HINTS: Shortcut[] = hints([...REVISIONS_SHORTCUTS]);

const HALF_KEYS: Record<GuardrailsHalf, readonly Shortcut[]> = {
  rules: RULES_SHORTCUTS,
  revisions: REVISIONS_SHORTCUTS,
};

export const halfHints = (
  level: GuardrailsLevel,
  half: GuardrailsHalf,
): Shortcut[] =>
  level === "domains" ? DOMAIN_HINTS : hints([...HALF_KEYS[half]]);

export function matchLevelKey(
  level: GuardrailsLevel,
  key: string,
  mods: KeyMods,
): string {
  const own: readonly Shortcut[] = level === "domains" ? [DESCEND] : [BACK];
  return matchShortcut([...own], key, mods)?.id ?? "";
}
