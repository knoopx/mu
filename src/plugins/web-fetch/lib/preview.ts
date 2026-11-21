import { headerLineOf, scopeRoomOf } from "../../core/lib/agent/toolPreview";
import { counted, partsLine } from "../../core/lib/agent/toolText";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import { urlLabel } from "../../../utils/urlText";
import { MAX_PAGE_CHARS } from "../constants";
import type { WebFetchDetails } from "../types";

export function fetchDetailsOf(
  item: ToolTranscriptItem,
): WebFetchDetails | undefined {
  const details = item.details as WebFetchDetails | undefined;
  if (details === undefined || details === null || typeof details !== "object")
    return undefined;
  return typeof details.url === "string" ? details : undefined;
}

export function urlOf(item: ToolTranscriptItem): string {
  const args = item.args as { url?: unknown } | undefined;
  if (typeof args?.url === "string") return args.url.trim();
  return fetchDetailsOf(item)?.url ?? "";
}

function headOf(url: string, counts: string): string {
  return headerLineOf(url === "" ? "" : urlLabel(url, scopeRoomOf(counts)), [
    counts,
  ]);
}

function figuresOf(details: WebFetchDetails): string {
  return partsLine(
    counted(details.chars, "character"),
    counted(details.lines, "line"),
    details.truncated ? `first ${String(MAX_PAGE_CHARS)} shown` : "",
    details.cached ? "from cache" : "",
  );
}

export function fetchPreviewOf(item: ToolTranscriptItem): string {
  const url = urlOf(item);
  const details = fetchDetailsOf(item);

  if (item.status === "running") return headOf(url, "");
  if (item.status === "error") return headOf(url, "failed");
  if (details === undefined) return headOf(url, "");
  if (details.status === "empty") return headOf(url, "no text");
  return headOf(url, partsLine(figuresOf(details)));
}
