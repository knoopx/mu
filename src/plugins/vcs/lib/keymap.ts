import {
  abandonChange,
  editChange,
  newChange,
  revertChange,
  squashChange,
  type WriteOutcome,
} from "./repo";
import { navDirectionOf } from "./nav";
import {
  FILES_SHORTCUTS,
  OPLOG_FILE_SHORTCUTS,
  OPLOG_SHORTCUTS,
  STACK_SHORTCUTS,
  matchShortcut,
  type KeyMods,
  type Shortcut,
} from "./shortcuts";
import type { FilePanelFocus, NavDirection, VcsPanelKind } from "../types";

const STACK_ACTION_IDS = new Set([
  "pick",
  "new",
  "edit",
  "split",
  "squash",
  "revert",
  "drop",
  "describe",
  "bookmark",
  "push",
  "revset",
]);

const FILES_ACTION_IDS = new Set([
  "open",
  "edit",
  "split",
  "split-hunk",
  "discard",
]);

const OPLOG_ACTION_IDS = new Set(["restore", "undo", "redo"]);

export const STACK_MUTATIONS: Record<
  string,
  (changeId: string) => Promise<WriteOutcome>
> = {
  new: newChange,
  edit: editChange,
  squash: squashChange,
  revert: revertChange,
  drop: abandonChange,
};

export const isBareKey = (mods: KeyMods): boolean =>
  mods.ctrl !== true && mods.alt !== true && mods.cmd !== true;

const PANEL_KEY_SETS: Record<
  VcsPanelKind,
  Record<FilePanelFocus, readonly Shortcut[]>
> = {
  changes: { stack: STACK_SHORTCUTS, files: FILES_SHORTCUTS },
  oplog: { stack: OPLOG_SHORTCUTS, files: OPLOG_FILE_SHORTCUTS },
};

const bindingCodes = (binding: string | string[]): string[] =>
  Array.isArray(binding) ? binding : binding.split("+").filter((c) => c !== "");

const CONTROL_CODES = new Set(["ctrl", "alt", "cmd"]);

const isChord = (shortcut: Shortcut): boolean =>
  shortcut.kbds.some((binding) =>
    bindingCodes(binding)
      .slice(0, -1)
      .some((code) => CONTROL_CODES.has(code.toLowerCase())),
  );

const pressIsChord = (mods: KeyMods): boolean =>
  mods.ctrl === true || mods.alt === true || mods.cmd === true;

export interface PanelKeyMatch {
  id: string;

  chord: boolean;
}

export function matchPanelKeyOf(
  panel: VcsPanelKind,
  focus: FilePanelFocus,
  key: string,
  mods: KeyMods,
): PanelKeyMatch | null {
  const hit = matchShortcut([...PANEL_KEY_SETS[panel][focus]], key, mods);
  if (hit === null) return null;
  const chord = isChord(hit);
  if (chord === false && pressIsChord(mods)) return null;
  return { id: hit.id, chord };
}

export function matchPanelKey(
  panel: VcsPanelKind,
  focus: FilePanelFocus,
  key: string,
  mods: KeyMods,
): string {
  return matchPanelKeyOf(panel, focus, key, mods)?.id ?? "";
}

export interface ListKeys {
  actionsOpen: boolean;
  canFocusFiles: boolean;

  nav: (direction: NavDirection) => void;
  focusFiles: () => void;
  first: () => void;
  last: () => void;
  run: (id: string) => boolean;
}

function runListKey(
  id: string,
  actions: ReadonlySet<string>,
  keys: ListKeys,
): boolean {
  const direction = navDirectionOf(id);
  if (direction !== null) {
    keys.nav(direction);
    return true;
  }
  if (id === "focus-right") {
    if (keys.canFocusFiles) keys.focusFiles();
    return true;
  }
  if (id === "home") {
    keys.first();
    return true;
  }
  if (id === "end") {
    keys.last();
    return true;
  }
  if (keys.actionsOpen && actions.has(id)) return keys.run(id);
  return false;
}

export function runStackKey(id: string, keys: ListKeys): boolean {
  return runListKey(id, STACK_ACTION_IDS, keys);
}

export function runOplogKey(id: string, keys: ListKeys): boolean {
  return runListKey(id, OPLOG_ACTION_IDS, keys);
}

export interface FileKeys {
  actionsOpen: boolean;

  nav: (direction: NavDirection) => void;
  focusStack: () => void;
  scroll: (down: boolean) => void;
  first: () => void;
  last: () => void;
  pick: () => boolean;
  run: (id: string) => boolean;
}

export function runFileKey(id: string, keys: FileKeys): boolean {
  const direction = navDirectionOf(id);
  if (direction !== null) {
    keys.nav(direction);
    return true;
  }
  if (id === "focus-left") {
    keys.focusStack();
    return true;
  }
  // The files half has rows of its own to stand on, so `home` and `end` are
  // the first and last file, the same jump the stack half answers with.
  if (id === "home") {
    keys.first();
    return true;
  }
  if (id === "end") {
    keys.last();
    return true;
  }
  if (id === "scroll-up") {
    keys.scroll(false);
    return true;
  }
  if (id === "scroll-down") {
    keys.scroll(true);
    return true;
  }
  if (id === "pick") return keys.pick();
  if (keys.actionsOpen && FILES_ACTION_IDS.has(id)) return keys.run(id);
  return false;
}
