import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { limitOf, limitParam } from "../../core/lib/agent/searchParams";
import { toolResult } from "../../core/lib/agent/toolText";
import {
  DEFAULT_RESULT_LIMIT,
  MAX_RESULT_LIMIT,
  MEMORY_HISTORY_TOOL,
  MEMORY_TOOLSET,
} from "../constants";
import { historyAnswerOf } from "../lib/answer";
import { nameParam } from "../lib/params";
import { memoryStore } from "../lib/store";
import type { MemoryFigure } from "../types";

const Parameters = Type.Object({
  name: nameParam(
    "The record's name (`procedure.key-rotation`, or just `key-rotation`) whose versions to read.",
  ),
  limit: limitParam(
    "versions",
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT,
    "Newest first. The store keeps every version; this is how many one answer prints.",
  ),
});

export const memoryHistoryTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_HISTORY_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "history",
  label: "Read a memory's history",
  description:
    "Reads one record's versions, newest first: what changed, why the writer said it changed, and" +
    "whether the change came from a tool or from the person at the screen. Every write leaves a" +
    "snapshot, so a version reads back what the record said then, and not what it says now. Use it" +
    "when a record disagrees with what you can see. The version that changed tells you whether the" +
    "record is stale or the world is. A forgotten name keeps its versions here.",
  promptSnippet: "Read a record's versions and the reason each change was made",
  promptGuidelines: [
    "When a remembered fact contradicts the repository, read its history before deciding which is wrong.",
    "A forgotten record keeps its history. A `forget` version says who removed it and why.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const asked = params.name.trim();
    const limit = limitOf(params.limit, DEFAULT_RESULT_LIMIT, MAX_RESULT_LIMIT);

    const concept = memoryStore.get(asked, "all", false);
    const versions = memoryStore.history(asked, limit);
    const counts = memoryStore.counts();

    if (concept === null && versions.length === 0) {
      const figure: MemoryFigure = {
        status: "not-found",
        kind: "history",
        scope: "all",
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

    const figure: MemoryFigure = {
      status: versions.length === 0 ? "empty" : "ok",
      kind: "history",
      scope: "all",
      query: concept === null ? asked : concept.name,
      concepts: concept === null ? [] : [concept],
      total: versions.length,
      held: counts.held,
      links: counts.links,
      version: concept?.version ?? versions[0]?.version ?? 0,
      versions,
      edges: [],
      error: "",
      reason: concept?.writeReason ?? versions[0]?.reason ?? "",
    };

    return toolResult(historyAnswerOf(concept, asked, versions), figure);
  },
};
