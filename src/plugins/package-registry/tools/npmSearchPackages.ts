import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { limitParam } from "../../core/lib/agent/searchParams";
import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "../constants";
import { searchAnswerOf } from "../lib/registry/answer";
import { searchNpm } from "../lib/npm/search";
import type { SearchFigure } from "../types";
import { PACKAGE_REGISTRIES_TOOLSET } from "../constants";

const Parameters = Type.Object({
  query: Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "What to look for — keywords, not a sentence. A scoped name (@scope/name) finds that scope.",
  }),
  limit: limitParam("packages", DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT),
});

export const npmSearchPackagesTool: PluginTool<
  typeof Parameters,
  SearchFigure
> = {
  name: "npm-search-packages",
  toolsets: [PACKAGE_REGISTRIES_TOOLSET],
  icon: "search",
  label: "npm Search",
  description:
    "Searches the npm registry and returns ranked packages: name, latest version, " +
    "publish date, publisher and description. The ranking is the registry's own, so " +
    "the order carries popularity, quality and maintenance. Read one package with " +
    "`npm-fetch` when the list is not enough.",
  promptSnippet: "Search npm for packages by keyword and get the ranked list",
  promptGuidelines: [
    "Use npm-search-packages before npm-fetch when the exact package name is not known; a registry search is keyword-shaped, so keep it to one or two words.",
    "The rank is the registry's ranking, not a review: read the package's record before recommending it.",
    "A name found here is handed to npm-fetch as `package`, with its scope still attached.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params, signal) {
    const figure = await searchNpm({
      query: params.query,
      ...(params.limit === undefined ? {} : { limit: params.limit }),
      signal,
    });

    return toolResult(searchAnswerOf(figure), figure);
  },
};
