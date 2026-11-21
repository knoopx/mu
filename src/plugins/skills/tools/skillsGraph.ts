import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import { SKILLS_GRAPH_TOOL, SKILLS_ICON } from "../constants";
import { graphAnswerOf } from "../lib/answer";
import { linksOf } from "../lib/links";
import { edgesOf, figureOf, nameParam } from "../lib/params";
import type { SkillStore } from "../lib/store";
import type { SkillsFigure } from "../types";

const Parameters = Type.Object({
  name: Type.Optional(
    nameParam(
      "A skill name, to answer that skill's relations. Leave it out for the whole set.",
    ),
  ),
});

export function skillsGraphTool(
  store: SkillStore,
): PluginTool<typeof Parameters, SkillsFigure> {
  return {
    name: SKILLS_GRAPH_TOOL,
    icon: SKILLS_ICON,
    label: "Read the skill graph",
    description:
      "Shows how the skills relate to each other. It lists which skills name other skills to be read together, which skills mention each other in their text, and which names lead to a skill that is no longer available. Pass a name for that skill's relations in both directions, or pass nothing for the whole set. The whole set also shows the skills nothing points at and the names that lead nowhere. Read this before rewriting a skill that several others point at.",
    promptSnippet:
      "Show which skills are read together, and which names lead nowhere",
    promptGuidelines: [
      "Read the graph before deciding that two skills should be merged, because the stated relation is better than a guess.",
      "A name that leads nowhere is a defect. A skill is sending readers to something that was dropped, so fix the skill or write the missing one.",
    ],
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const shelf = store.shelf();
      const asked = (params.name ?? "").trim().toLowerCase();
      const links = linksOf(shelf.rows);
      const answer = graphAnswerOf(shelf, asked);
      const missed =
        asked !== "" && !shelf.rows.some((row) => row.name === asked);
      const shown =
        asked === ""
          ? links
          : links.filter((link) => link.from === asked || link.to === asked);

      const figure: SkillsFigure = figureOf("graph", shelf, {
        status:
          shelf.rows.length === 0 || missed
            ? missed
              ? "not-found"
              : "no-results"
            : "ok",
        query: asked,
        edges: edgesOf(shown),
        names: asked === "" ? shelf.rows.map((row) => row.name) : [asked],
        links: shown.filter((link) => !link.dangling).length,
        dangling: shown.filter((link) => link.dangling).length,
        ...(missed ? { error: `no skill named "${asked}"` } : {}),
      });

      return toolResult(answer, figure);
    },
  };
}
