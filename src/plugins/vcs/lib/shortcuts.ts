import {
  PAGED_NAV,
  hints,
  matchShortcut,
  type KeyMods,
  type Shortcut,
} from "adwaita-gpuix/shortcuts";

export type { KeyMods, Shortcut };
export { hints, matchShortcut };

const FOCUS_RIGHT: Shortcut = {
  id: "focus-right",
  kbds: ["tab"],
  desc: "files",
  hidden: true,
};
const FOCUS_LEFT: Shortcut = {
  id: "focus-left",
  kbds: ["tab"],
  desc: "stack",
  hidden: true,
};

const FOCUS_OPS: Shortcut = {
  id: "focus-left",
  kbds: ["tab"],
  desc: "operations",
};

const SCROLL_KEYS: Shortcut[] = [
  {
    id: "scroll-up",
    kbds: [["shift", "pageup"]],
    desc: "scroll",
    hidden: true,
  },
  {
    id: "scroll-down",
    kbds: [["shift", "pagedown"]],
    desc: "scroll",
    hidden: true,
  },
];

const OPEN_KEYS: Shortcut[] = [
  { id: "open", kbds: ["o"], desc: "open" },
  { id: "edit", kbds: ["e"], desc: "edit" },
];

export const STACK_SHORTCUTS: Shortcut[] = [
  ...PAGED_NAV,
  FOCUS_RIGHT,
  { id: "pick", kbds: ["enter"], desc: "insert" },
  { id: "new", kbds: ["n"], desc: "new" },
  { id: "edit", kbds: ["e"], desc: "edit" },
  { id: "split", kbds: ["s"], desc: "split" },
  { id: "squash", kbds: ["f"], desc: "squash" },
  { id: "revert", kbds: ["r"], desc: "revert" },
  { id: "drop", kbds: ["delete"], desc: "drop" },
  { id: "describe", kbds: ["d"], desc: "describe" },
  { id: "bookmark", kbds: ["b"], desc: "bookmark" },
  { id: "push", kbds: [["ctrl", "p"]], desc: "push" },

  { id: "revset", kbds: [["ctrl", "/"]], desc: "revset" },
];

export const FILES_SHORTCUTS: Shortcut[] = [
  ...PAGED_NAV,
  FOCUS_LEFT,
  { id: "pick", kbds: ["enter"], desc: "insert" },
  ...OPEN_KEYS,
  ...SCROLL_KEYS,
  { id: "split", kbds: ["s"], desc: "split" },
  { id: "split-hunk", kbds: ["h"], desc: "split hunks" },
  { id: "discard", kbds: ["delete"], desc: "discard" },
];

export const OPLOG_SHORTCUTS: Shortcut[] = [
  ...PAGED_NAV,
  FOCUS_RIGHT,
  { id: "restore", kbds: ["r"], desc: "restore" },
  { id: "undo", kbds: ["u"], desc: "undo" },
  { id: "redo", kbds: [["shift", "u"]], desc: "redo" },
];

export const OPLOG_FILE_SHORTCUTS: Shortcut[] = [
  ...PAGED_NAV,
  FOCUS_OPS,
  ...OPEN_KEYS,
  ...SCROLL_KEYS,
];

export const STACK_HINTS = hints(STACK_SHORTCUTS);
export const FILES_HINTS = hints(FILES_SHORTCUTS);
export const OPLOG_HINTS = hints(OPLOG_SHORTCUTS);
export const OPLOG_FILE_HINTS = hints(OPLOG_FILE_SHORTCUTS);
