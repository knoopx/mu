import type { AskFocus, AskMode } from "../types";

export type ShortcutSource = "element" | "window";

const LIST_OWNED_IDS = new Set([
  "up",
  "down",
  "home",
  "end",
  "toggle",
  "accept",
  "submit",
  "freeform",
  "extra",
  "cancel",
]);

const TEXT_OWNED_IDS = new Set(["back", "cancel"]);

export function claimShortcut(
  source: ShortcutSource,
  id: string,
  focus: AskFocus,
): boolean {
  if (source === "element")
    return focus === "list" ? LIST_OWNED_IDS.has(id) : TEXT_OWNED_IDS.has(id);
  return focus === null;
}

export interface AskShortcutContext {
  id: string;
  source: ShortcutSource;
  mode: AskMode;
  freeformOnly: boolean;
  rowCount: number;

  move: (delta: number) => void;
  jumpTo: (target: number) => void;
  activate: () => void;
  toggleActive: () => boolean;
  advance: () => void;
  setMode: (mode: AskMode) => void;
  toggleComment: () => void;
  escape: () => void;
  cancel: () => void;
}

type AskShortcutHandler = (ctx: AskShortcutContext) => boolean;

const listOnly = (ctx: AskShortcutContext): boolean =>
  ctx.mode === "select" && ctx.rowCount > 0;

const HANDLERS: Record<string, AskShortcutHandler> = {
  up: (ctx) => {
    if (!listOnly(ctx)) return false;
    ctx.move(-1);
    return true;
  },
  down: (ctx) => {
    if (!listOnly(ctx)) return false;
    ctx.move(1);
    return true;
  },
  home: (ctx) => {
    if (!listOnly(ctx)) return false;
    ctx.jumpTo(0);
    return true;
  },
  end: (ctx) => {
    if (!listOnly(ctx)) return false;
    ctx.jumpTo(ctx.rowCount - 1);
    return true;
  },
  accept: (ctx) => {
    if (ctx.mode !== "select") return false;
    ctx.activate();
    return true;
  },
  toggle: (ctx) => listOnly(ctx) && ctx.toggleActive(),
  submit: (ctx) => {
    if (ctx.mode !== "select") return false;
    ctx.advance();
    return true;
  },
  freeform: (ctx) => {
    if (ctx.freeformOnly) return false;
    ctx.setMode("freeform");
    return true;
  },
  extra: (ctx) => {
    if (ctx.freeformOnly) return false;
    ctx.toggleComment();
    return true;
  },
  back: (ctx) => {
    if (ctx.freeformOnly) return false;
    ctx.setMode("select");
    return true;
  },
  cancel: (ctx) => {
    if (ctx.mode === "select") ctx.escape();
    else ctx.cancel();
    return true;
  },
};

export function runAskShortcut(ctx: AskShortcutContext): boolean {
  const handler = HANDLERS[ctx.id];
  if (handler === undefined) return false;
  return handler(ctx);
}
