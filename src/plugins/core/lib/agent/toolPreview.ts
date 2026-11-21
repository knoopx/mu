import type { ToolTranscriptItem } from "./transcriptState";
import { clipText } from "./toolText";
import { firstLine, singleLine } from "../../../../utils/truncate";

const TOOL_PREVIEW_MAX = 96;

const SCOPE_GIVEWAY = 4;

const SCOPE_ROOM_MIN = 8;

const HEADER_PREVIEW_MAX = 72;

export function headerSnippet(
  value: string,
  max: number = HEADER_PREVIEW_MAX,
): string {
  return clipText(singleLine(value), max);
}

export function scopeRoomOf(
  counts: string,
  max: number = TOOL_PREVIEW_MAX,
): number {
  return counts === ""
    ? max
    : Math.max(SCOPE_ROOM_MIN, max - counts.length - SCOPE_GIVEWAY);
}

export function headerLineOf(
  scope: string,
  tail: readonly string[],
  max: number = TOOL_PREVIEW_MAX,
): string {
  const line = singleLine(scope);
  const counts = singleLine(tail.filter((word) => word !== "").join(" · "));
  if (counts === "") return clipText(line, max);
  if (line === "") return clipText(counts, max);
  return `${clipText(line, scopeRoomOf(counts, max))} · ${counts}`;
}

export const errorLineOf = (error: string | null | undefined): string =>
  firstLine(error ?? "");

export interface ToolPreviewVocabulary {
  running: Readonly<Record<string, string>>;

  runningDefault: string;

  clean: readonly string[];

  empty: Readonly<Record<string, string>>;

  emptyDefault: string;

  stated: Readonly<Record<string, string>>;
}

const FAILED_TEXT = "failed";

function toolPreviewFallback(
  item: ToolTranscriptItem,
  max: number = TOOL_PREVIEW_MAX,
): string {
  const line = firstLine(item.output);

  if (item.status === "error")
    return line === "" ? FAILED_TEXT : clipText(line, max);
  return line === "" ? "" : clipText(line, max);
}

export function toolNoteOf(
  item: ToolTranscriptItem,
  stated: string,
  failure: string,
): string {
  if (item.status !== "error") return stated;
  const line = firstLine(item.output);
  return line === "" ? failure : line;
}

export function toolPreviewLine<T extends { status: string }>(
  item: ToolTranscriptItem,
  view: T | null,
  words: ToolPreviewVocabulary,
  scopeOf: (tool: string, view: T) => string,
  max: number = TOOL_PREVIEW_MAX,
): string {
  const tool = item.name.toLowerCase();
  if (item.status === "running")
    return words.running[tool] ?? words.runningDefault;

  if (view === null) return toolPreviewFallback(item, max);

  if (view.status === "failed") {
    const said = scopeOf(tool, view);
    return said === "" ? FAILED_TEXT : clipText(said, max);
  }

  const stated = words.stated[view.status];
  if (stated !== undefined) return stated;

  if (words.clean.includes(view.status))
    return words.empty[tool] ?? words.emptyDefault;

  return clipText(scopeOf(tool, view), max);
}
