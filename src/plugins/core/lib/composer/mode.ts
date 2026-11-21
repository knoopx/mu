import { clamp } from "../../../../utils/clamp";

export type ComposerTarget =
  | "model"
  | "thinking"
  | "session"
  | "file"
  | "path"
  | "changes"
  | "oplog"
  | "tree"
  | "theme"
  | "accent"
  | "userMessageHistory"
  | "guardrails"
  | "plugins"
  | "shell"
  | "projects"
  | "symbols"
  | "skills"
  | "memories"
  | "revset"
  | "bookmark"
  | "fileFilter"
  | "todo";

export const CORE_DELETABLE_TARGETS: ComposerTarget[] = ["session", "file"];

export const coreAnswersDeleteFor = (target: ComposerTarget): boolean =>
  CORE_DELETABLE_TARGETS.includes(target);

const CYCLE_TARGETS: ComposerTarget[] = ["userMessageHistory"];

export function isCycleTarget(
  target: ComposerTarget | null,
): target is ComposerTarget {
  return target !== null && CYCLE_TARGETS.includes(target);
}

export interface PanelFrame {
  target: ComposerTarget;

  index: number;

  query: string;
}

export interface PickMode {
  kind: "pick";

  target: ComposerTarget;

  index: number;

  query: string;

  under: PanelFrame[];
}

// A composer of its own, standing where the root draft stands: no list, no
// cursor, one fresh line the named panel answers. `under` holds the band that
// stood before it, so the way back leads there and not to the draft.
export interface ComposeMode {
  kind: "compose";

  target: ComposerTarget;

  query: string;

  under: PanelFrame[];
}

export type ComposerMode =
  | { kind: "draft" }
  | { kind: "commands"; index: number; query: string }
  | PickMode
  | ComposeMode;

export type PickIntent = "complete" | "commit";

export const draftMode = (): ComposerMode => ({ kind: "draft" });

export const commandsMode = (query = ""): ComposerMode => ({
  kind: "commands",
  index: 0,
  query,
});

export const pickMode = (
  target: ComposerTarget,
  query = "",
  under: PanelFrame[] = [],
): ComposerMode => ({
  kind: "pick",
  target,
  index: 0,
  query,
  under,
});

// Every ask for a draft composer stands a new one: an empty line, whatever the
// line held before.
export const composeMode = (
  target: ComposerTarget,
  under: PanelFrame[] = [],
): ComposeMode => ({
  kind: "compose",
  target,
  query: "",
  under,
});

export type ComposerEvent =
  | { type: "openCommands" }
  | {
      type: "descend";
      target: ComposerTarget;
    }
  | {
      type: "openPick";
      target: ComposerTarget;
      cycle?: boolean;
      count?: number;
    }
  | {
      type: "openCompose";
      target: ComposerTarget;
    }
  | { type: "openChanges" }
  | { type: "setQuery"; query: string }
  | { type: "move"; delta: number; count: number }
  | { type: "page"; delta: number; pageSize: number; count: number }
  | { type: "first"; count: number }
  | { type: "last"; count: number }
  | { type: "close" };

type IndexEvent = Extract<
  ComposerEvent,
  { type: "move" | "page" | "first" | "last" }
>;

function retainedQuery(mode: ComposerMode, target: ComposerTarget): string {
  return mode.kind === "pick" && mode.target === target ? mode.query : "";
}

function openPick(
  mode: ComposerMode,
  target: ComposerTarget,
  cycle: boolean,
  count: number,
): ComposerMode {
  const alreadyOpen = mode.kind === "pick" && mode.target === target;
  if (cycle && alreadyOpen && mode.kind === "pick") {
    if (count === 0) return mode;
    return { ...mode, index: (mode.index + 1) % count };
  }

  return pickMode(target, alreadyOpen ? mode.query : "");
}

function openCompose(mode: ComposerMode, target: ComposerTarget): ComposeMode {
  if (mode.kind === "compose" && mode.target === target)
    return composeMode(target, mode.under);
  if (mode.kind === "pick")
    return composeMode(target, [...mode.under, frameOf(mode)]);
  return composeMode(target);
}

function descendMode(mode: ComposerMode, target: ComposerTarget): ComposerMode {
  if (mode.kind !== "pick" || mode.target === target) return mode;
  return pushFrame(mode, target);
}

const frameOf = (mode: PickMode): PanelFrame => ({
  target: mode.target,
  index: mode.index,
  query: mode.query,
});

const pushFrame = (mode: PickMode, target: ComposerTarget): PickMode => ({
  kind: "pick",
  target,
  index: 0,
  query: "",
  under: [...mode.under, frameOf(mode)],
});

const popFrame = (mode: PickMode | ComposeMode): ComposerMode => {
  const under = [...mode.under];
  const top = under.pop();
  if (top === undefined) return draftMode();
  return {
    kind: "pick",
    target: top.target,
    index: top.index,
    query: top.query,
    under,
  };
};

function nextIndex(mode: { index: number }, event: IndexEvent): number {
  switch (event.type) {
    case "move":
      return clamp(mode.index + event.delta, event.count - 1);
    case "page": {
      const page = Math.floor(mode.index / event.pageSize);
      const pages = Math.max(1, Math.ceil(event.count / event.pageSize));
      return clamp(
        clamp(page + event.delta, pages - 1) * event.pageSize,
        event.count - 1,
      );
    }
    case "first":
      return 0;
    case "last":
      return Math.max(0, event.count - 1);
  }
}

function navigate(mode: ComposerMode, event: IndexEvent): ComposerMode {
  if (mode.kind === "draft" || mode.kind === "compose") return mode;
  if (event.count === 0) return mode;
  return { ...mode, index: nextIndex(mode, event) };
}

export function transition(
  mode: ComposerMode,
  event: ComposerEvent,
): ComposerMode {
  switch (event.type) {
    case "openCommands":
      return commandsMode(mode.kind === "commands" ? mode.query : "");
    case "descend":
      return descendMode(mode, event.target);
    case "openPick":
      return openPick(
        mode,
        event.target,
        event.cycle === true,
        event.count ?? 0,
      );
    case "openCompose":
      return openCompose(mode, event.target);
    case "openChanges":
      return pickMode("changes", retainedQuery(mode, "changes"));
    case "setQuery":
      if (mode.kind === "draft") return mode;
      if (mode.kind === "compose") return { ...mode, query: event.query };
      return { ...mode, query: event.query, index: 0 };
    case "close":
      return ascendMode(mode);
    default:
      return navigate(mode, event);
  }
}

export function ascendMode(mode: ComposerMode): ComposerMode {
  if (mode.kind !== "pick" && mode.kind !== "compose") return draftMode();
  if (mode.under.length === 0) return draftMode();
  return popFrame(mode);
}

// The target the composer stands on, whether it hands out rows or holds a
// draft line of its own. Its chord is this target's, so one press closes what
// it opened.
export function standingTarget(mode: ComposerMode): ComposerTarget | null {
  if (mode.kind !== "pick" && mode.kind !== "compose") return null;
  return mode.target;
}

export function panelIsWorkedOn(
  mode: ComposerMode,
  target: ComposerTarget,
): boolean {
  if (mode.kind !== "pick" && mode.kind !== "compose") return false;
  return (
    mode.target === target ||
    mode.under.some((frame) => frame.target === target)
  );
}

export function panelDescendedFrom(mode: ComposerMode): PanelFrame | null {
  if (mode.kind !== "pick") return null;
  return mode.under.length === 0 ? null : mode.under[mode.under.length - 1];
}

// A band stands over the composer: rows to walk, and the field's keys answer
// them. A draft composer is not a band — it is the composer itself.
export function isBandMode(mode: ComposerMode): boolean {
  return mode.kind === "pick" || mode.kind === "commands";
}

export function isPanelMode(mode: ComposerMode): boolean {
  return mode.kind !== "draft";
}

export function isCompletionMode(mode: ComposerMode): boolean {
  return mode.kind === "pick" && mode.target === "path";
}

export function panelQuery(mode: ComposerMode): string {
  return mode.kind === "draft" ? "" : mode.query;
}

export function panelIndex(mode: ComposerMode, count: number): number {
  if (mode.kind === "draft" || mode.kind === "compose" || count === 0) return 0;
  return Math.min(mode.index, count - 1);
}

export function panelTarget(mode: ComposerMode): ComposerTarget | null {
  return mode.kind === "pick" || mode.kind === "compose" ? mode.target : null;
}

export function windowRows<T>(
  rows: readonly T[],
  index: number,
  maxVisible: number,
): { visible: T[]; start: number; end: number } {
  if (rows.length <= maxVisible)
    return { visible: [...rows], start: 0, end: rows.length };
  const half = Math.floor(maxVisible / 2);
  const start = clamp(index - half, rows.length - maxVisible);
  const end = Math.min(rows.length, start + maxVisible);
  return { visible: rows.slice(start, end), start, end };
}
