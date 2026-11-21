import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const DUCKDUCKGO_SEARCH_TOOL = "duckduckgo-search";

export const SEARCH_TOOL_LABEL = "Web Search";

export const GOOGLE_NEWS_SEARCH_TOOL = "google-news-search";

export const NEWS_TOOL_LABEL = "Google News";

export const WEB_TOOLSET: ToolsetRef = {
  name: "web",
  summary:
    "Search the open web and then read the page, news item, Reddit thread or video that answers the question",
};
