import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { MEMORY_GET_TOOL, MEMORY_TOOLSET, TRAIL_ROWS } from "../constants";
import { getAnswerOf } from "../lib/answer";
import { nameParam, readScopeParam, scopeOfRead } from "../lib/params";
import { memoryStore } from "../lib/store";
import type { MemoryFigure, ReadScope } from "../types";

const Parameters = Type.Object({
  name: nameParam(
    "The record's name (`procedure.key-rotation`, or just `key-rotation`), as `memory-search` or the index spells it.",
  ),
  scope: readScopeParam(
    "`all` (the default) reads the project first, then the user's own memory.",
  ),
});

export const memoryGetTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_GET_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "description",
  label: "Read a memory",
  description:
    "Reads one stored record whole: its summary, its details, its links, its labelled facts, and" +
    "the reason each version names. Take the name from `memory-search` rather than guessing one." +
    "A name that is not stored is answered as not found.",
  promptSnippet: "Read one record whole by its name",
  promptGuidelines: [
    "Read a record before acting on it. The summary routes, and the details hold the command, the evidence and the caveats.",
    "The version the record prints is the version `memory-update` and `memory-forget` must name.",
    "A remembered fact can be stale. Verify one that drifts when that is cheap or consequential.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const scope: ReadScope = scopeOfRead(params.scope);
    const asked = params.name.trim();
    const concept = memoryStore.get(asked, scope);
    const counts = memoryStore.counts();

    if (concept === null) {
      const figure: MemoryFigure = {
        status: "not-found",
        kind: "get",
        scope,
        query: asked,
        concepts: [],
        total: 0,
        held: counts.held,
        links: counts.links,
        version: 0,
        versions: [],
        edges: [],
        error: `no concept named "${asked}" is stored in this project's or the user's records`,
        reason: "",
      };
      return toolResult(
        `${figure.error}. Search for it with \`memory-search\` — the name may be spelled differently.`,
        figure,
      );
    }

    const versions = memoryStore.history(concept.name, TRAIL_ROWS);
    const figure: MemoryFigure = {
      status: "ok",
      kind: "get",
      scope,
      query: concept.name,
      concepts: [concept],
      total: 1,
      held: counts.held,
      links: counts.links,
      version: concept.version,
      versions,
      edges: [],
      error: "",
      reason: concept.writeReason,
    };
    return toolResult(getAnswerOf(concept, versions), figure);
  },
};
