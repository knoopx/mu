import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import { SKILLS_ICON, SKILLS_LIST_TOOL } from "../constants";
import { listAnswerOf, listedRows } from "../lib/answer";
import { figureOf, pagesOf } from "../lib/params";
import type { SkillStore } from "../lib/store";
import type { SkillsFigure } from "../types";

const Parameters = Type.Object({
  query: Type.Optional(
    Type.String({
      description:
        "A word to filter names and one-line descriptions. A word inside a skill body is what `skills-search` is for.",
    }),
  ),
});

export function skillsListTool(
  store: SkillStore,
): PluginTool<typeof Parameters, SkillsFigure> {
  return {
    name: SKILLS_LIST_TOOL,
    icon: SKILLS_ICON,
    label: "List skills",
    description:
      "Lists the skills this conversation can read. This includes the skills this build ships and the ones past conversations wrote. Each row gives the name, the one-line description, where the skill came from, and why it was kept. The conversation prompt already names them, so use this call when that list was cut short, or when you need to tell a shipped skill from a kept one. `query` filters names and one-line descriptions only, so use `skills-search` for a word inside a skill body.",
    promptSnippet: "List the skills this conversation can read",
    promptGuidelines: [
      "Read a skill before the task it describes, and not after the task went wrong.",
      "A skill a plugin ships describes that plugin's own tools. A skill a conversation wrote is somebody's note. Read both when both apply, and weigh them separately.",
    ],
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const shelf = store.shelf();
      const query = params.query ?? "";
      const rows = listedRows(shelf, query);

      const figure: SkillsFigure = figureOf("list", shelf, {
        status: rows.length === 0 ? "no-results" : "ok",
        query,
        pages: pagesOf(rows),
        names: rows.map((row) => row.name),
      });

      return toolResult(listAnswerOf(shelf, query), figure);
    },
  };
}
