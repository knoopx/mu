import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { limitParam } from "../../core/lib/agent/searchParams";
import {
  DEFAULT_NEWS_LIMIT,
  DEFAULT_NEWS_WINDOW,
  MAX_NEWS_LIMIT,
} from "../lib/googleNews/constants";
import { searchNews } from "../lib/googleNews/search";
import { GOOGLE_NEWS_SEARCH_TOOL, NEWS_TOOL_LABEL } from "../constants";
import type { NewsSearchDetails, NewsSearchParams } from "../types";
import { WEB_TOOLSET } from "../constants";

const Parameters = Type.Object({
  query: Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "What the writing is about — a company, a person, a topic, a ticker. Plain keywords, not a question sentence.",
  }),
  when: Type.Optional(
    Type.String({
      description: `How far back to ask: a count of days or weeks — 1d, 7d, 30d (default ${DEFAULT_NEWS_WINDOW})`,
    }),
  ),
  limit: limitParam("headlines", DEFAULT_NEWS_LIMIT, MAX_NEWS_LIMIT),
});

export const googleNewsSearchTool: PluginTool<
  typeof Parameters,
  NewsSearchDetails
> = {
  name: GOOGLE_NEWS_SEARCH_TOOL,
  toolsets: [WEB_TOOLSET],
  icon: "article",
  label: NEWS_TOOL_LABEL,
  description:
    "Searches Google News for a subject and returns headlines with the outlet that " +
    "published each, its publication age, and a link to it. Use it for what is being " +
    "written about a company, a person or a topic, with `when` for how far back (1d, " +
    "7d, 30d). Read one headline with `web-fetch`.",
  promptSnippet:
    "Search Google News headlines for a subject and get outlet, date and link",
  promptGuidelines: [
    "Use google-news-search for what is being written about a subject; use duckduckgo-search for documents, code and anything not in the news.",
    "`when` is how far back the feed is asked (1d, 7d, 30d) — a month of writing and a day of it are different answers, and the answer names which it gave.",
    "The list is the feed's ranking, not newest first; the publication age rides every row, so read it before calling something recent.",
    "A headline is a pointer, not the article: take its link to web-fetch for the text.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params: NewsSearchParams, signal) {
    const outcome = await searchNews({
      query: params.query,
      ...(params.when === undefined ? {} : { when: params.when }),
      ...(params.limit === undefined ? {} : { limit: params.limit }),
      ...(signal === undefined ? {} : { signal }),
    });

    return toolResult(outcome.text, {
      status: outcome.status,
      query: outcome.query,
      window: outcome.window,
      headlines: outcome.headlines,
      count: outcome.headlines.length,
      notShown: outcome.notShown,
      error: outcome.error,
      elapsedMs: outcome.elapsedMs,
      cached: outcome.cached,
    });
  },
};
