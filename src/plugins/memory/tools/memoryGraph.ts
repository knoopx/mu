import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { limitOf, limitParam } from "../../core/lib/agent/searchParams";
import { toolResult } from "../../core/lib/agent/toolText";
import {
  DEFAULT_RESULT_LIMIT,
  GRAPH_EDGE_ROWS,
  MAX_RESULT_LIMIT,
  MEMORY_GRAPH_TOOL,
  MEMORY_TOOLSET,
} from "../constants";
import { storeGraphTextOf, tiesTextOf } from "../lib/answer";
import {
  danglingNamesOf,
  neighboursOf,
  resolvedLinksOf,
} from "../lib/graph";
import { nameParam } from "../lib/params";
import { memoryStore } from "../lib/store";
import type { MemoryEdge, MemoryFigure } from "../types";

const Parameters = Type.Object({
  name: Type.Optional(
    nameParam(
      "One record, and the answer is its ties both ways (`skill.key-rotation`, or just `key-rotation`). Leave it out to walk the whole store.",
    ),
  ),
  limit: limitParam(
    "ties",
    DEFAULT_RESULT_LIMIT,
    MAX_RESULT_LIMIT,
    "For a walk, how many records one answer lists; for one record, how many ties it prints.",
  ),
});

export const memoryGraphTool: PluginTool<typeof Parameters, MemoryFigure> = {
  name: MEMORY_GRAPH_TOOL,
  toolsets: [MEMORY_TOOLSET],
  icon: "hub",
  label: "Follow a record's ties",
  description:
    "Answers which records point at which, and which names lead nowhere. Name one record and it" +
    " answers that record's ties both ways: what it points at, and what points at it. Leave the name" +
    " out and it walks the store: how many ties it holds, which records carry the most, and every" +
    " name no record holds. An instruction page of kind `skill` keeps the same ties, so a page that" +
    " says read it with another is a link, and a page pointing at a name nobody wrote is reported.",
  promptSnippet:
    "Read one record's ties, or walk the store for ties and names that lead nowhere",
  promptGuidelines: [
    "Follow a tie before acting on it. `memory-graph(name)` says which records and pages go together, and which names lead to nothing.",
    "A name no record holds is a broken promise: write that record, or drop the tie. Leave it and the next reader asks for a page that is not there.",
    "Before re-naming or forgetting a record, read what points at it. The ties in are the records that would be left pointing at nothing.",
  ],
  parameters: Parameters,

  async execute(_toolCallId, params) {
    const asked = (params.name ?? "").trim();
    const limit = limitOf(params.limit, DEFAULT_RESULT_LIMIT, MAX_RESULT_LIMIT);
    const concepts = memoryStore.ensureLoaded().concepts;
    const counts = memoryStore.counts();

    if (asked !== "") {
      const concept = memoryStore.get(asked, "all", false);
      if (concept === null) {
        const figure: MemoryFigure = {
          status: "not-found",
          kind: "graph",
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

      const neighbours = neighboursOf(concept.name, concepts);
      const edges: MemoryEdge[] = neighbours
        .slice(0, limit)
        .map((tie) => ({
          from: tie.direction === "out" ? concept.name : tie.name,
          to: tie.direction === "out" ? tie.name : concept.name,
          rel: tie.rel,
          dangling: !tie.resolved,
        }));

      const figure: MemoryFigure = {
        status: neighbours.length === 0 ? "empty" : "ok",
        kind: "graph",
        scope: "all",
        query: concept.name,
        concepts: [concept],
        total: neighbours.length,
        held: counts.held,
        links: counts.links,
        version: concept.version,
        versions: [],
        edges,
        error: "",
        reason: "",
      };
      return toolResult(tiesTextOf(concept, neighbours, limit), figure);
    }

    const links = resolvedLinksOf(concepts);
    const dangling = danglingNamesOf(concepts);
    const busiest = [...concepts]
      .filter((concept) => concept.links.length > 0)
      .sort(
        (left, right) =>
          right.links.length - left.links.length ||
          left.name.localeCompare(right.name),
      )
      .slice(0, limit);

    const figure: MemoryFigure = {
      status: links.length === 0 ? "empty" : "ok",
      kind: "graph",
      scope: "all",
      query: "",
      concepts: busiest,
      total: links.length,
      held: counts.held,
      links: counts.links,
      version: 0,
      versions: [],
      edges: links.slice(0, GRAPH_EDGE_ROWS).map((link) => ({
        from: link.from,
        to: link.to,
        rel: link.rel,
        dangling: link.dangling,
      })),
      error: "",
      reason: "",
    };

    return toolResult(
      storeGraphTextOf(busiest, links.length, dangling),
      figure,
    );
  },
};
