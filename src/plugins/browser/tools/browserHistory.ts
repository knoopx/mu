import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BROWSER_HISTORY_TOOL,
  BROWSER_TOOLSET,
  DEFAULT_PLACES_LIMIT,
  MAX_PLACES_LIMIT,
} from "../constants";
import { answerOf } from "../lib/answer";
import { figureOf } from "../lib/figure";
import {
  epochOffset,
  historyFrom,
  historySql,
  findPlacesDb,
  sqliteRows,
} from "../lib/places";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  query: Type.String({
    minLength: 1,
    maxLength: 200,
    description: "Words to look for inside a visited URL or page title.",
  }),

  limit: Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: MAX_PLACES_LIMIT,
      description: `Pages to return (default ${String(DEFAULT_PLACES_LIMIT)}).`,
    }),
  ),

  offset: Type.Optional(
    Type.Number({
      minimum: 0,
      maximum: 10_000,
      description: "Pages to skip first, to page deeper into the visits.",
    }),
  ),
});

export const browserHistoryTool: PluginTool<typeof Parameters, BrowserFigure> =
  {
    name: BROWSER_HISTORY_TOOL,
    toolsets: [BROWSER_TOOLSET],
    icon: "history",
    label: "Search browsing history",
    description:
      "Searches the pages the user visited, read from the browser's own `places.sqlite`, and " +
      "answers most-recent-first with the URL, title, when it was last visited and how often. " +
      "The browser does not have to be open. Read-only, and it never writes to the database.",
    promptSnippet: "Search visited pages by word, most recent first",
    promptGuidelines: [
      "Search history to find a page the human saw but no longer has open, or to see what work happened around a topic.",
      "The newest visit of each page is the one reported, so a page visited once a year ago does not read as recent.",
      "A page never visited, and a page saved but never opened, are not the same read: saved pages come from `browser-bookmarks`.",
    ],
    executionMode: "parallel",
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const startedAt = Date.now();
      const query = params.query.trim();
      const limit = params.limit ?? DEFAULT_PLACES_LIMIT;
      const offset = params.offset ?? 0;

      if (query === "") {
        const figure = figureOf({
          action: "history",
          status: "failed",
          startedAt,
          limit,
          error: "no words to search for — give query",
        });
        return toolResult(answerOf(figure), figure);
      }

      const db = findPlacesDb();
      if (db.error !== "") {
        const figure = figureOf({
          action: "history",
          status: "failed",
          startedAt,
          query,
          limit,
          error: db.error,
        });
        return toolResult(answerOf(figure), figure);
      }

      const shift = await epochOffset(db.path);
      const read = await sqliteRows(
        db.path,
        historySql(query, limit, offset, shift),
      );
      const rows = historyFrom(read.rows);

      const figure = figureOf({
        action: "history",
        status:
          read.error !== ""
            ? read.error.includes("not on PATH")
              ? "missing"
              : "failed"
            : rows.length === 0
              ? "no-match"
              : "ok",
        startedAt,
        history: rows,
        total: rows.length,
        query,
        limit,
        database: db.path,
        error: read.error,
      });
      return toolResult(answerOf(figure), figure);
    },
  };
