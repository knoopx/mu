import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { limitParam } from "../../core/lib/agent/searchParams";
import {
  DEFAULT_RESULT_LIMIT,
  MAX_RESULT_LIMIT,
} from "../lib/duckduckgo/constants";
import { searchDuckDuckGo } from "../lib/duckduckgo/search";
import { DUCKDUCKGO_SEARCH_TOOL, SEARCH_TOOL_LABEL } from "../constants";
import type { WebSearchDetails, WebSearchParams } from "../types";
import { WEB_TOOLSET } from "../constants";

const SearchParametersSchema = Type.Object({
  query: Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "Search query string — plain keywords, not a question sentence and not a URL",
  }),
  limit: limitParam("ranked results", DEFAULT_RESULT_LIMIT, MAX_RESULT_LIMIT),
});

async function executeWebSearch(
  params: WebSearchParams,
  signal?: AbortSignal,
): Promise<AgentToolResult<WebSearchDetails>> {
  const outcome = await searchDuckDuckGo({
    query: params.query,
    limit: params.limit,
    signal,
  });

  return {
    content: [{ type: "text", text: outcome.text }],
    details: {
      status: outcome.status,
      query: outcome.query,
      results: outcome.results,
      count: outcome.results.length,
      elapsedMs: outcome.elapsedMs,
    },
  };
}

export const duckduckgoSearchTool: PluginTool<
  typeof SearchParametersSchema,
  WebSearchDetails
> = {
  name: DUCKDUCKGO_SEARCH_TOOL,
  toolsets: [WEB_TOOLSET],
  icon: "search",
  label: SEARCH_TOOL_LABEL,
  description:
    "Searches the open web on DuckDuckGo and answers with ranked results — title, URL and " +
    "snippet — each URL a direct link to the page it points at, ready for `web-fetch` to " +
    "read. Only the ordinary links come back: no ads, no sponsored content.",
  promptSnippet:
    "Search DuckDuckGo for a query and get ranked titles, URLs and snippets",
  promptGuidelines: [
    "Use duckduckgo-search for general web research, current events, library APIs, error messages and anything not in the repo.",
    "Keep queries short and keyword-shaped (names, terms, error text); a sentence-style query returns weaker results.",
    "Take the URL from a result and fetch that page when the snippet is not enough — do not re-search the same topic with bigger words.",
    "Results are ranked; rank 1 is not ground truth. Cross-check facts that matter against a primary source.",
  ],

  executionMode: "parallel",
  parameters: SearchParametersSchema,

  async execute(_toolCallId, params, signal) {
    return executeWebSearch(params, signal);
  },
};
