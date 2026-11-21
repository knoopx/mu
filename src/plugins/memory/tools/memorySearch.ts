import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  limitOf,
  limitParam,
  queryWordsOf,
} from "../../core/lib/agent/searchParams";
import { toolResult } from "../../core/lib/agent/toolText";
import {
  DEFAULT_RESULT_LIMIT,
  MAX_RESULT_LIMIT,
  MEMORY_SEARCH_TOOL,
  MEMORY_TOOLSET,
} from "../constants";
import { searchAnswerOf } from "../lib/answer";
import {
  kindsOf,
  kindsParam,
  readScopeParam,
  scopeOfRead,
} from "../lib/params";
import { memoryStore } from "../lib/store";
import type { MemoryFigure, ReadScope } from "../types";

const Parameters = Type.Object({
  query: Type.String({
    minLength: 1,
    maxLength: 200,
    description:
      "A few words, as the store writes them: a slug, a tag, a person's name, a system. Every word counts on its own — more words match more, not less.",
  }),
  scope: readScopeParam(
    "`all` (the default) is this project's memory and the user's own; `project` or `global` narrow it.",
  ),
  kinds: kindsParam,
  limit: limitParam(
    "concepts",
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT,
    "The answer names how many matched beyond the ones it lists.",
  ),
});

export const memorySearchTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_SEARCH_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "search",
  label: "Search memory",
  description:
    "Searches what this project and this user remember: people, systems, decisions, procedures," +
    " incidents, and the whole text of every instruction page of kind `skill`. Every word counts on" +
    " its own, so more words match more; a word that sits only inside a page's body still finds it," +
    " which is what an index of one-line summaries cannot answer. The answer carries names and" +
    " summaries and not the records, so read one with `memory-get` before acting on it. The answer" +
    " says how many matched beyond the ones listed.",
  promptSnippet:
    "Search the store. The answer is slugs and summaries, so read a hit before using it.",
  promptGuidelines: [
    "Search before re-deriving. The store is indexed by slug, tag, person name and system name.",
    "A search is a cut, not the whole store, and the answer says how many matched. Read one record with `memory-get` before you act on it, and treat it as possibly stale.",
    "Do not answer from a summary alone. The details hold the exact command, the evidence and the caveats.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const query = queryWordsOf(params.query, 200);
    const scope: ReadScope = scopeOfRead(params.scope);
    const limit = limitOf(params.limit, DEFAULT_RESULT_LIMIT, MAX_RESULT_LIMIT);
    const cut = kindsOf(params.kinds);

    const page = memoryStore.search(query, scope, limit, cut);
    const counts = memoryStore.counts();
    const figure: MemoryFigure = {
      status: page.concepts.length === 0 ? "no-results" : "ok",
      kind: "search",
      scope,
      query,
      concepts: page.concepts,
      total: page.total,
      held: counts.held,
      links: counts.links,
      version: 0,
      versions: [],
      edges: [],
      error: memoryStore.current.error,
      reason: "",
    };

    return toolResult(searchAnswerOf(figure), figure);
  },
};
