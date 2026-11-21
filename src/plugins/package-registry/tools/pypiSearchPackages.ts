import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { limitParam } from "../../core/lib/agent/searchParams";
import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "../constants";
import { searchAnswerOf } from "../lib/registry/answer";
import { searchPypi } from "../lib/pypi/search";
import type { SearchFigure } from "../types";
import { PACKAGE_REGISTRIES_TOOLSET } from "../constants";

const Parameters = Type.Object({
  query: Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "What to look for — keywords, not a sentence. An exact project name finds that project.",
  }),
  limit: limitParam("projects", DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT),
});

export const pypiSearchPackagesTool: PluginTool<
  typeof Parameters,
  SearchFigure
> = {
  name: "pypi-search-packages",
  toolsets: [PACKAGE_REGISTRIES_TOOLSET],
  icon: "search",
  label: "PyPI Search",
  description:
    "Searches PyPI and returns the projects its search ranked: name, latest version, " +
    "and summary. One query returns one page, so narrow the words to see more. Read one " +
    "project with `pypi-fetch` when the list is not enough.",
  promptSnippet: "Search PyPI for Python packages and get the ranked projects",
  promptGuidelines: [
    "Use pypi-search-packages before pypi-fetch when the exact project name is not known; keep the query to one or two words.",
    "The order is PyPI's own page ranking; a project at the top is not a vetted project.",
    "A project found here is handed to pypi-fetch as `package` — PyPI folds `-`, `_` and `.` to the same name, so either spelling works.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params, signal) {
    const figure = await searchPypi({
      query: params.query,
      ...(params.limit === undefined ? {} : { limit: params.limit }),
      signal,
    });

    return toolResult(searchAnswerOf(figure), figure);
  },
};
