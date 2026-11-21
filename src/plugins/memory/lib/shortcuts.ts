import { hints, type Shortcut } from "adwaita-gpuix/shortcuts";

const FOCUS_VERSIONS: Shortcut = {
  id: "focus-versions",
  kbds: ["tab"],
  desc: "versions",
};

const FOCUS_RECORDS: Shortcut = {
  id: "focus-records",
  kbds: ["tab"],
  desc: "records",
};

export const RECORDS_SHORTCUTS: Shortcut[] = [FOCUS_VERSIONS];

export const VERSIONS_SHORTCUTS: Shortcut[] = [FOCUS_RECORDS];

export const RECORDS_HINTS = hints(RECORDS_SHORTCUTS);
export const VERSIONS_HINTS = hints(VERSIONS_SHORTCUTS);

export type BandHalf = "records" | "versions";

export const halfHints = (half: BandHalf): Shortcut[] =>
  half === "records" ? [...RECORDS_HINTS] : [...VERSIONS_HINTS];
