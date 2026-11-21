import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  BROWSER_BOOKMARKS_TOOL,
  BROWSER_TOOLSET,
  DEFAULT_PLACES_LIMIT,
  MAX_PLACES_LIMIT,
} from "../constants";
import { answerOf } from "../lib/answer";
import { figureOf } from "../lib/figure";
import {
  bookmarkSql,
  bookmarksFrom,
  profilePlacesDb,
  sqliteRows,
} from "../lib/places";
import type { BrowserFigure } from "../types";

const Parameters = Type.Object({
  query: Type.Optional(
    Type.String({
      maxLength: 200,
      description:
        "Words to look for inside a bookmark title or URL. Empty lists the newest bookmarks.",
    }),
  ),

  profile: Type.Optional(
    Type.String({
      maxLength: 120,
      description:
        "Firefox profile folder under ~/.mozilla/firefox. Empty uses the profile whose database changed last.",
    }),
  ),

  limit: Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: MAX_PLACES_LIMIT,
      description: `Bookmarks to return (default ${String(DEFAULT_PLACES_LIMIT)}).`,
    }),
  ),

  offset: Type.Optional(
    Type.Number({
      minimum: 0,
      maximum: 10_000,
      description: "Bookmarks to skip first, to page past a crowded folder.",
    }),
  ),
});

export const browserBookmarksTool: PluginTool<
  typeof Parameters,
  BrowserFigure
> = {
  name: BROWSER_BOOKMARKS_TOOL,
  toolsets: [BROWSER_TOOLSET],
  icon: "bookmark",
  label: "Search bookmarks",
  description:
    "Searches the bookmarks the user saved, read straight from the browser's own " +
    "`places.sqlite`, and answers newest first with the title, URL, domain and the day it was " +
    "added. The browser does not have to be open. Read-only.",
  promptSnippet: "Search the browser's saved bookmarks by word, newest first",
  promptGuidelines: [
    "Search bookmarks when the human says they saved a page, and skip the web search that would compete with their own list.",
    "One word matches more than a phrase: the search looks for each word inside the title or the URL.",
    "A page read is not a visit — saved pages come from here, pages merely seen come from `browser-history`.",
  ],
  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const startedAt = Date.now();
    const query = (params.query ?? "").trim();
    const profile = (params.profile ?? "").trim();
    const limit = params.limit ?? DEFAULT_PLACES_LIMIT;
    const offset = params.offset ?? 0;

    const db = profilePlacesDb(profile);
    if (db.error !== "") {
      const figure = figureOf({
        action: "bookmarks",
        status: "failed",
        startedAt,
        query,
        profile,
        limit,
        error: db.error,
      });
      return toolResult(answerOf(figure), figure);
    }

    const read = await sqliteRows(db.path, bookmarkSql(query, limit, offset));
    const rows = bookmarksFrom(read.rows);

    const figure = figureOf({
      action: "bookmarks",
      status:
        read.error !== ""
          ? read.error.includes("not on PATH")
            ? "missing"
            : "failed"
          : rows.length === 0
            ? "no-match"
            : "ok",
      startedAt,
      bookmarks: rows,
      total: rows.length,
      query,
      profile,
      limit,
      database: db.path,
      error: read.error,
    });
    return toolResult(answerOf(figure), figure);
  },
};
