import { definePlugin } from "../core/lib/plugin/manifest";
import {
  isSearchTool,
  searchHasBody,
  searchPreviewOf,
  SearchResults,
} from "./components/SearchResults";
import {
  isNewsTool,
  newsHasBody,
  newsPreviewOf,
  NewsResults,
} from "./components/NewsResults";
import { duckduckgoSearchTool } from "./tools/duckduckgoSearch";
import { googleNewsSearchTool } from "./tools/googleNewsSearch";

export const webSearchPlugin = definePlugin(
  "web-search",
  {
    title: "Web search",
    summary: "Searches the web and finds news about a subject.",
    icon: "search",
    category: "agent",
  },
  (app) => {
    app.tools.register(duckduckgoSearchTool, googleNewsSearchTool);

    app.log.rows({
      key: "search",
      owns: isSearchTool,

      body: (item) =>
        searchHasBody(item) ? <SearchResults item={item} /> : null,
      preview: searchPreviewOf,
    });

    app.log.rows({
      key: "news",
      owns: isNewsTool,
      body: (item) => (newsHasBody(item) ? <NewsResults item={item} /> : null),
      preview: newsPreviewOf,
    });
  },
);
