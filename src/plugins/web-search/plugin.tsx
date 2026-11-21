import { definePlugin } from "../core/lib/plugin/manifest";
import { WEB_SEARCH_IDENTITY } from "./identity";
import {
  isSearchCommand,
  searchHasBody,
  searchPreviewOf,
  SearchResults,
} from "./components/SearchResults";
import {
  isNewsCommand,
  newsHasBody,
  newsPreviewOf,
  NewsResults,
} from "./components/NewsResults";
import { duckduckgoSearchCommand } from "./tools/duckduckgoSearch";
import { googleNewsSearchCommand } from "./tools/googleNewsSearch";

export const webSearchPlugin = definePlugin(
  "web-search",
  WEB_SEARCH_IDENTITY,
  (app) => {
    app.commands.register(duckduckgoSearchCommand, googleNewsSearchCommand);

    app.log.rows({
      key: "search",
      owns: isSearchCommand,

      body: (item) =>
        searchHasBody(item) ? <SearchResults item={item} /> : null,
      preview: searchPreviewOf,
    });

    app.log.rows({
      key: "news",
      owns: isNewsCommand,
      body: (item) => (newsHasBody(item) ? <NewsResults item={item} /> : null),
      preview: newsPreviewOf,
    });
  },
);
