import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { limitOf, limitParam } from "../../core/lib/agent/searchParams";
import { toolResult } from "../../core/lib/agent/toolText";
import {
  DEFAULT_RESULT_LIMIT,
  MAX_RESULT_LIMIT,
  MEMORY_CATALOG_TOOL,
  MEMORY_TOOLSET,
} from "../constants";
import { catalogAnswerOf } from "../lib/answer";
import {
  kindsOf,
  kindsParam,
  readScopeParam,
  scopeOfRead,
} from "../lib/params";
import { memoryStore } from "../lib/store";
import type { MemoryFigure, ReadScope } from "../types";

const Parameters = Type.Object({
  scope: readScopeParam(
    "`all` (the default) is this project's memory and the user's own; `project` or `global` narrow it.",
  ),
  kinds: kindsParam,
  limit: limitParam(
    "concepts",
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT,
    "The answer states how many the scope holds beyond the ones it lists.",
  ),
});

export const memoryCatalogTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_CATALOG_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "list-alt",
  label: "List memories",
  description:
    "Lists what the store holds: this project's records, the user's own, and the instruction pages" +
    " of kind `skill` — shipped by this build or kept by an earlier conversation — in one store" +
    " that outlives the conversation. The order is this project's knowledge first, then importance," +
    " then what was reached for most recently. Each line gives the name, kind, scope and one-line" +
    " summary. `kinds: [\"skill\"]` answers with the pages alone. The answer states the whole count," +
    " so a short list is not the whole store. It carries summaries and not details, so use" +
    " `memory-search` when there is a question.",
  promptSnippet:
    "List the store in reading order when the index in front of the model stopped short",
  promptGuidelines: [
    "Use it to see what is remembered at all. A store you have not looked through is a store you will re-derive facts for.",
    "A catalog line only routes. Read the record with `memory-get` before acting on it.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const scope: ReadScope = scopeOfRead(params.scope);
    const limit = limitOf(params.limit, DEFAULT_RESULT_LIMIT, MAX_RESULT_LIMIT);
    const cut = kindsOf(params.kinds);

    const page = memoryStore.list(scope, limit, cut);
    const counts = memoryStore.counts();
    const figure: MemoryFigure = {
      status: page.concepts.length === 0 ? "empty" : "ok",
      kind: "catalog",
      scope,
      query: "",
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

    return toolResult(catalogAnswerOf(figure), figure);
  },
};
