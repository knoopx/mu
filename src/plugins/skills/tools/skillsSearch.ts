import { Type } from "typebox";

import { limitOf, limitParam } from "../../core/lib/agent/searchParams";
import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  SEARCH_DEFAULT_LIMIT,
  SEARCH_MAX_LIMIT,
  SKILLS_ICON,
  SKILLS_SEARCH_TOOL,
} from "../constants";
import { searchAnswerOf } from "../lib/answer";
import { figureOf, hitPagesOf } from "../lib/params";
import type { SkillStore } from "../lib/store";
import type { SkillsFigure } from "../types";

const Parameters = Type.Object({
  query: Type.String({
    description:
      "The words to look for inside the skills, such as a name, a command, a tool or a symptom. Each word is matched on its own, and the strongest skills come first.",
  }),
  limit: limitParam(
    "skills",
    SEARCH_DEFAULT_LIMIT,
    SEARCH_MAX_LIMIT,
    ". The answer says how many skills matched, so a short list does not mean few matches.",
  ),
});

export function skillsSearchTool(
  store: SkillStore,
): PluginTool<typeof Parameters, SkillsFigure> {
  return {
    name: SKILLS_SEARCH_TOOL,
    icon: SKILLS_ICON,
    label: "Search skills",
    description:
      "Searches the full text of the skills this conversation carries, and not only their names and one-line descriptions. The answer gives the skill, why it matched, and the words around the match. Use it when no line in the skill index fits the task, and when a symptom or a command needs to be traced to the skill that describes it. A match is not an answer, so read the skill with `skills-read` before acting on it.",
    promptSnippet: "Search inside the skills when no index line fits the task",
    promptGuidelines: [
      "The index shows names and one-line descriptions only, so a skill that the index did not list is one search away.",
      "Read the skill a search found before re-deriving the procedure yourself.",
    ],
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const shelf = store.shelf();
      const query = (params.query ?? "").trim();
      const found = store.search(
        query,
        limitOf(params.limit, SEARCH_DEFAULT_LIMIT, SEARCH_MAX_LIMIT),
      );

      const figure: SkillsFigure = figureOf("search", shelf, {
        status: found.hits.length === 0 ? "no-results" : "ok",
        query,
        held: shelf.rows.length,
        found: found.total,
        pages: hitPagesOf(found.hits),
        names: found.hits.map((hit) => hit.row.name),
      });

      return toolResult(searchAnswerOf(shelf, query, found), figure);
    },
  };
}
