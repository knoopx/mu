import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { toolResult } from "../../core/lib/agent/toolText";

import { DEFAULT_PAGE_CHARS, MAX_TABS_PER_READ } from "../constants";
import type { BrowserFigure, PageRecord } from "../types";
import { answerOf } from "./answer";
import { fetchPage, targetIds } from "./bridge";
import { figureOf } from "./figure";

/**
 * Reads the tabs one `bruvtab` read covers, the named ones or the open ones,
 * and stops at the first tab that failed: `browser-text` and `browser-html`
 * differ only in the kind of read they ask for.
 */
export async function readTabs(
  kind: "text" | "html",
  askedIds: readonly string[],
  maxChars: number | undefined,
): Promise<AgentToolResult<BrowserFigure>> {
  const limit = maxChars ?? DEFAULT_PAGE_CHARS;
  const startedAt = Date.now();
  const targets = await targetIds(askedIds);

  if (targets.status !== "ok") {
    const figure = figureOf({
      action: kind,
      status: targets.status,
      startedAt,
      error: targets.error,
      limit,
    });
    return toolResult(answerOf(figure), figure);
  }

  const ids = targets.ids.slice(0, MAX_TABS_PER_READ);
  const pages: PageRecord[] = [];
  let error = "";

  for (const id of ids) {
    const read = await fetchPage(kind, id, limit);
    if (read.error !== "") {
      error = read.error;
      break;
    }
    pages.push(read.page);
  }

  const figure = figureOf({
    action: kind,
    status: error !== "" ? "failed" : pages.length === 0 ? "empty" : "ok",
    startedAt,
    pages,
    total: ids.length,
    omitted: Math.max(0, targets.ids.length - ids.length),
    error,
    limit,
  });
  return toolResult(answerOf(figure), figure);
}
