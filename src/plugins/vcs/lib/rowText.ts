import { firstLine } from "../../../utils/truncate";
import { relativeAge } from "../../core/lib/utils/time";
import { NO_DESCRIPTION, SHORT_GRAPH_ID, STAMP_CHARS } from "../constants";

export function rowLabel(description: string): string {
  return firstLine(description) || NO_DESCRIPTION;
}

const BOOKMARK_NAMES = 3;

export function bookmarkMark(names: readonly string[]): string {
  if (names.length <= BOOKMARK_NAMES) return names.join(" ");
  const shown = names.slice(0, BOOKMARK_NAMES).join(" ");
  return `${shown} +${String(names.length - BOOKMARK_NAMES)}`;
}

export function operationAge(time: string): string {
  return relativeAge(stampOf(time));
}

export function stampOf(stamp: string): string {
  return stamp.trim().slice(0, STAMP_CHARS);
}

export function idListOf(ids: string): string[] {
  return ids
    .split(/\s+/)
    .filter((id) => id.length > 0)
    .map((id) => id.slice(0, SHORT_GRAPH_ID));
}

export function nameListOf(...parts: readonly string[]): string[] {
  return parts
    .flatMap((part) => part.split(/[,\s]+/))
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}
