import type { EventPayload } from "@gpuix/native";
import type { NativeRenderer } from "@gpuix/react";
import { getKeybindings } from "../../../../keybindings/manager";
import { keyEventOf } from "../../../../keys";
import { handleListKey, listStepOf } from "../ui/listNav";
import type { BandCursor } from "./panelCursor";
import {
  isCompletionMode,
  isCycleTarget,
  isPanelMode,
  panelTarget,
  standingTarget,
  type ComposerEvent,
  type ComposerMode,
  type PickIntent,
} from "./mode";
import { isDeleteRowKey, isEditRowKey, isOpenRowKey } from "./shortcuts";
import { host } from "../../../registry";
import { panelChordOf, panelDescends, panelHotkeys } from "../plugin/surfaces";
import { viewerHoldsKeystroke } from "../ui/imageViewer";

// The window route's own chords. A standing panel that spells one of them for
// its own work answers the press from the band, and the window keeps its hands
// off: the todos panel's `ctrl+n` drafts, it does not start a session.
const WINDOW_CHORDS: readonly string[] = [
  "ui.newSession",
  "ui.newWindow",
  "ui.debug",
];

function windowChordHeld(event: EventPayload): boolean {
  if (event.isHeld === true) return false;
  const pressed = keyEventOf(event);
  return WINDOW_CHORDS.some((id) => getKeybindings().matches(pressed, id));
}

// Whether the chord was spent in front of the window. A band and a draft
// composer both have an element that answers keys, so a panel spelling `ctrl+n`
// for its own work keeps the press, and the same press must not also start a
// session behind it. The plain draft stands no panel and answers no chord of
// the window's: there the press is the window's, and starts a session.
function windowChordSpentHere(
  event: EventPayload,
  ctx: ComposerKeyContext,
): boolean {
  if (!windowChordHeld(event)) return false;
  if (!isPanelMode(ctx.mode)) return false;
  return ctx.fieldOwnsFocus() || ctx.listOwnsFocus();
}

const PASTE_KEY_ID = "composer.paste";
const CLEAR_KEY_ID = "composer.clear";
const FOLLOW_UP_KEY_ID = "composer.followUp";
const AUTOCOMPLETE_KEY_ID = "editor.autocomplete";

const composerHotkeys = (): Array<{ id: string; event: ComposerEvent }> => [
  { id: "composer.commands", event: { type: "openCommands" } },
  ...panelHotkeys(host()),
];

// The chord of what the composer stands on, band or draft composer: one press
// closes what the same press opened.
function standingChordOf(mode: ComposerMode): string | null {
  const target = standingTarget(mode);
  return target === null ? null : panelChordOf(host(), target);
}

const NAV_KEYS = new Set([
  "up",
  "arrowup",
  "down",
  "arrowdown",
  "pgup",
  "pageup",
  "page_up",
  "pgdown",
  "pagedown",
  "page_down",
  "escape",
]);

const SUBMIT_KEYS = new Set(["enter"]);
const BOUNDARY_KEYS = new Set(["home", "end"]);

export interface ComposerKeyContext {
  mode: ComposerMode;
  panelOpen: boolean;

  panelFillsBand: boolean;
  isStreaming: boolean;
  value: string;
  count: number;
  maxVisible: number;

  send: (event: ComposerEvent) => void;

  pickActive: (intent: PickIntent) => void;

  onComplete?: () => void;

  onDraft?: (text: string) => void;

  onDelete?: () => void;

  onOpen?: () => void;

  onEdit?: () => void;
  onClear?: () => void;
  onPaste?: () => void;
  onAbort: () => void;

  onFollowUp?: () => void;
  onHistory?: () => void;

  bandCursor?: BandCursor;

  wideKey?: (event: EventPayload) => boolean;

  panelKey?: (event: EventPayload) => boolean;

  renderer: NativeRenderer;
  listOwnsFocus: () => boolean;
  fieldOwnsFocus: () => boolean;
}

export function panelOwner(mode: ComposerMode, panelOpen: boolean): string {
  if (!panelOpen) return "";
  if (mode.kind === "commands") return "commands";
  return mode.kind === "pick" ? mode.target : "";
}

// Where the keyboard stands, read off the renderer without a throw ever leaving
// this thread: a renderer too busy to answer in time says nothing, and a press
// whose focus cannot be read is answered as if nothing in front of it held the
// keyboard. A throw here would land on the thread that draws.
export function focusedIdOf(renderer: NativeRenderer): number | null {
  if (typeof renderer.getFocusedElementId !== "function") return null;
  try {
    return renderer.getFocusedElementId() ?? null;
  } catch {
    return null;
  }
}

export function ownsFocused(
  node: number | null,
  focused: number | null,
): boolean {
  return node !== null && focused === node;
}

export function ownsFocus(
  node: number | null,
  renderer: NativeRenderer,
): boolean {
  return ownsFocused(node, focusedIdOf(renderer));
}

const lowerKey = (event: EventPayload): string =>
  (event.key ?? "").toLowerCase();

function isPasteKey(event: EventPayload): boolean {
  if (event.isHeld === true) return false;
  return getKeybindings().matches(keyEventOf(event), PASTE_KEY_ID);
}

function isClearKey(event: EventPayload): boolean {
  if (event.isHeld === true) return false;
  return getKeybindings().matches(keyEventOf(event), CLEAR_KEY_ID);
}

function isAutocompleteKey(event: EventPayload): boolean {
  if (event.isHeld === true) return false;
  return getKeybindings().matches(keyEventOf(event), AUTOCOMPLETE_KEY_ID);
}

// The same round trip as the focus question, and the same rule: no throw on the
// thread that draws.
export const hasTextSelection = (renderer: NativeRenderer): boolean => {
  try {
    return (renderer.getSelectedText?.() ?? "").length > 0;
  } catch {
    return false;
  }
};

function isBare(event: EventPayload): boolean {
  const mods = event.modifiers;
  return mods?.ctrl !== true && mods?.alt !== true && mods?.cmd !== true;
}

function typedCharacter(event: EventPayload, key: string): string | undefined {
  if (key === "enter" || key === "tab") return undefined;
  const chars = event.keyChar;
  if (chars === undefined || chars.length !== 1) return undefined;
  return chars === "\n" || chars === "\r" ? undefined : chars;
}

function composerHotkey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  const keys = getKeybindings();
  const hotkey = composerHotkeys().find((h) =>
    keys.matches(keyEventOf(event), h.id),
  );
  if (hotkey === undefined) return false;
  const target = hotkey.event.type === "openPick" ? hotkey.event.target : null;
  const openTarget = standingTarget(ctx.mode);
  if (isCycleTarget(target) && target === openTarget) {
    ctx.send({ type: "openPick", target, cycle: true, count: ctx.count });
    return true;
  }
  if (openTarget !== null && hotkey.id === standingChordOf(ctx.mode)) {
    ctx.send({ type: "close" });
    return true;
  }
  ctx.send(hotkey.event);
  return true;
}

function clearKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  if (ctx.onClear === undefined) return false;
  if (!isClearKey(event)) return false;
  if (ctx.mode.kind !== "draft") return false;
  if (ctx.isStreaming) return false;
  if (ctx.fieldOwnsFocus() && hasTextSelection(ctx.renderer)) return false;
  ctx.onClear();
  return true;
}

function wayBack(ctx: ComposerKeyContext): boolean {
  if (ctx.mode.kind === "draft") return false;
  ctx.send({ type: "close" });
  return true;
}

// Escape answers the scope the keyboard stands in, and only that one. A band
// that stands is nearer the person than the run behind it, so its Escape walks
// back out and leaves the run alone — the band's own hint row spells `esc` as
// close/back, and the press must do what the band says. With the plain draft
// standing, Escape is the window's stop press: it halts the agent's turn, or a
// command line still writing into the log. With nothing running, it leaves the
// history browse.
function escapeKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  if (lowerKey(event) !== "escape") return false;
  if (ctx.mode.kind !== "draft") return wayBack(ctx);
  if (ctx.isStreaming) {
    ctx.onAbort();
    return true;
  }
  if (ctx.value.trim().length === 0) {
    ctx.onHistory?.();
    return true;
  }
  return false;
}

function followUpKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  if (ctx.onFollowUp === undefined) return false;
  // A draft composer holds the keyboard and its Enter belongs to the panel, so
  // the run's follow-up answers only while the plain draft stands.
  if (isPanelMode(ctx.mode)) return false;
  if (event.isHeld === true) return false;
  if (!getKeybindings().matches(keyEventOf(event), FOLLOW_UP_KEY_ID))
    return false;
  ctx.onFollowUp();
  return true;
}

function pasteKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  if (ctx.onPaste === undefined || ctx.mode.kind !== "draft") return false;
  if (!isPasteKey(event)) return false;
  ctx.onPaste();
  return true;
}

function completionKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  if (!isAutocompleteKey(event)) return false;
  if (ctx.panelOpen === true) {
    const target = panelTarget(ctx.mode);
    const descends = target !== null && panelDescends(host(), target);
    if (isCompletionMode(ctx.mode) === false && descends === false)
      return false;
    ctx.pickActive("complete");
    return true;
  }
  if (ctx.mode.kind !== "draft" || ctx.onComplete === undefined) return false;
  ctx.onComplete();
  return true;
}

function bandCursorKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  const cursor = ctx.bandCursor;
  if (cursor === undefined) return false;
  if (lowerKey(event) !== "tab") return false;
  cursor.focus(cursor.held === true ? "list" : "pane");
  return true;
}

function panelListKeys(event: EventPayload, ctx: ComposerKeyContext): void {
  handleListKey(event, {
    onUp: () => ctx.send({ type: "move", delta: -1, count: ctx.count }),
    onDown: () => ctx.send({ type: "move", delta: 1, count: ctx.count }),
    onPageUp: () =>
      ctx.send({
        type: "page",
        delta: -1,
        pageSize: ctx.maxVisible,
        count: ctx.count,
      }),
    onPageDown: () =>
      ctx.send({
        type: "page",
        delta: 1,
        pageSize: ctx.maxVisible,
        count: ctx.count,
      }),
    onEnter: () => ctx.pickActive("commit"),

    onEscape: () => wayBack(ctx),
  });
}

function rowWriterOf(
  event: EventPayload,
  ctx: ComposerKeyContext,
): (() => void) | undefined {
  if (ctx.onOpen !== undefined && isOpenRowKey(event)) return ctx.onOpen;
  if (ctx.onEdit !== undefined && isEditRowKey(event)) return ctx.onEdit;
  if (ctx.onDelete !== undefined && isDeleteRowKey(event)) return ctx.onDelete;
  return undefined;
}

// A row chord belongs to the standing panel, so it answers before the band's
// chords: the file panel's `ctrl+o` opens the file under the cursor, and the
// app-wide `ctrl+o`, the repo operation log, stays shut.
function panelRowKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  const write = rowWriterOf(event, ctx);
  if (write === undefined) return false;
  write();
  return true;
}

function panelNavKey(
  event: EventPayload,
  ctx: ComposerKeyContext,
  submit: boolean,
): boolean {
  if (!ctx.panelOpen || ctx.mode.kind === "draft") return false;
  const key = lowerKey(event);

  const cursor = ctx.bandCursor;
  if (cursor !== undefined && cursor.held === true) {
    const step = listStepOf(key);
    if (step !== null) {
      cursor.step(step);
      return true;
    }
  }

  if (BOUNDARY_KEYS.has(key)) {
    if (ctx.count === 0) return false;
    ctx.send(
      key === "home"
        ? { type: "first", count: ctx.count }
        : { type: "last", count: ctx.count },
    );
    return true;
  }

  if (NAV_KEYS.has(key) === false && !(submit === true && SUBMIT_KEYS.has(key)))
    return false;
  panelListKeys(event, ctx);
  return true;
}

function handlePanelKey(
  event: EventPayload,
  ctx: ComposerKeyContext,
  submit: boolean,
): void {
  if (!ctx.panelOpen || ctx.mode.kind === "draft") return;
  const { mode } = ctx;
  const key = lowerKey(event);
  const bare = isBare(event);

  const setQuery = (query: string): void => {
    ctx.onDraft?.(query);
    ctx.send({ type: "setQuery", query });
  };

  if (bare && key === "backspace") {
    setQuery(mode.query.slice(0, -1));
    return;
  }

  const char = typedCharacter(event, key);
  if (bare && char !== undefined) {
    setQuery(mode.query + char);
    return;
  }

  panelNavKey(event, ctx, submit);
}

function composerKey(event: EventPayload, ctx: ComposerKeyContext): boolean {
  return (
    composerHotkey(event, ctx) || escapeKey(event, ctx) || clearKey(event, ctx)
  );
}

// A scope nearer the front than the band answers the keystroke: the picture
// viewer, the band's own pane, the standing panel, the row chords, the band
// cursor, path completion.
function heldElsewhere(event: EventPayload, ctx: ComposerKeyContext): boolean {
  return (
    viewerHoldsKeystroke() ||
    ctx.wideKey?.(event) === true ||
    ctx.panelKey?.(event) === true ||
    panelRowKey(event, ctx) ||
    bandCursorKey(event, ctx) ||
    (ctx.bandCursor === undefined && completionKey(event, ctx))
  );
}

export function composerFieldKey(
  event: EventPayload,
  ctx: ComposerKeyContext,
): void {
  if (heldElsewhere(event, ctx)) return;
  if (pasteKey(event, ctx)) return;
  if (followUpKey(event, ctx)) return;
  if (clearKey(event, ctx)) return;
  if (composerKey(event, ctx)) return;
  if (ctx.panelOpen !== true) return;
  if (ctx.panelFillsBand === true) {
    handlePanelKey(event, ctx, true);
    return;
  }
  panelNavKey(event, ctx, false);
}

export function composerListKey(
  event: EventPayload,
  ctx: ComposerKeyContext,
): void {
  if (heldElsewhere(event, ctx)) return;
  if (composerKey(event, ctx)) return;
  handlePanelKey(event, ctx, true);
}

// The window route stands behind the band and the front pane: it answers only
// while the keyboard stands outside them, so a chord of a standing panel and an
// app-wide chord never both answer one press.
export function composerGlobalKey(
  event: EventPayload,
  ctx: ComposerKeyContext,
): boolean {
  const bandHoldsKeys = ctx.fieldOwnsFocus() || ctx.listOwnsFocus();

  if (viewerHoldsKeystroke()) return false;
  // A window chord is a global shortcut, and a global shortcut answers in the
  // global scope only: while a panel stands and holds the keyboard the press is
  // that panel's to spend, and the window route keeps its hands off. The panel's
  // own element answers it, and this reports the press spent so it answers once.
  if (windowChordSpentHere(event, ctx)) return true;
  // The field and the panel band answer their keystrokes from their own element.
  if (bandHoldsKeys) return false;
  if (ctx.wideKey?.(event) === true) return true;
  if (ctx.panelKey?.(event) === true) return true;
  if (panelRowKey(event, ctx)) return true;
  if (bandCursorKey(event, ctx)) return true;
  if (pasteKey(event, ctx)) return true;
  if (ctx.bandCursor === undefined && completionKey(event, ctx)) return true;
  if (composerKey(event, ctx)) return true;
  return panelNavKey(event, ctx, true);
}
