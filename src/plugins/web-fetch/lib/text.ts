import { blocks, counted, partsLine } from "../../core/lib/agent/toolText";
import { MAX_PAGE_CHARS } from "../constants";
import type { WebFetchDetails } from "../types";

export function pageAnswer(details: WebFetchDetails): string {
  if (details.status === "empty")
    return [
      `No text came back from ${details.url}.`,
      "The page draws itself with JavaScript, is a file rather than a document, or refused the read — a second attempt here costs a page load and answers the same way, so go back to the search snippet or another source.",
    ].join(" ");

  const head = partsLine(
    details.url,
    counted(details.chars, "character"),
    counted(details.lines, "line"),
    details.truncated ? `first ${String(MAX_PAGE_CHARS)} characters` : "",
    details.cached ? "from cache" : "",
  );

  const kept =
    details.fullPath === undefined
      ? ""
      : `The whole page is kept at ${details.fullPath} — read that file for the part cut here, rather than fetching the page again.`;

  return blocks(head, kept, details.page);
}
