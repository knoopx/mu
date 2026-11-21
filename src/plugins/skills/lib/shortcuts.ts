import { hints, type Shortcut } from "adwaita-gpuix/shortcuts";

export type SkillsHalf = "pages" | "revisions";

const FOCUS_REVISIONS: Shortcut = {
  id: "focus-revisions",
  kbds: ["tab"],
  desc: "versions",
};

const FOCUS_PAGES: Shortcut = {
  id: "focus-pages",
  kbds: ["tab"],
  desc: "pages",
};

export const PAGES_SHORTCUTS: readonly Shortcut[] = [FOCUS_REVISIONS];

export const REVISIONS_SHORTCUTS: readonly Shortcut[] = [FOCUS_PAGES];

export const PAGES_HINTS: Shortcut[] = hints([...PAGES_SHORTCUTS]);

export const REVISIONS_HINTS: Shortcut[] = hints([...REVISIONS_SHORTCUTS]);

const HALF_HINTS: Record<SkillsHalf, Shortcut[]> = {
  pages: PAGES_HINTS,
  revisions: REVISIONS_HINTS,
};

export const halfHints = (half: SkillsHalf): Shortcut[] => HALF_HINTS[half];
