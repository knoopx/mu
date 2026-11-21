import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import { KNOWN_NAMES_MAX, SKILLS_ICON, SKILLS_READ_TOOL } from "../constants";
import { notFoundOf, readAnswerOf } from "../lib/answer";
import { danglingOf, neighbourhoodOf, statedLinksOf } from "../lib/links";
import { figureOf, nameParam, pageOf } from "../lib/params";
import type { SkillStore } from "../lib/store";
import type { SkillsFigure } from "../types";

const Parameters = Type.Object({
  name: nameParam("one lower-case word"),
});

export function skillsReadTool(
  store: SkillStore,
): PluginTool<typeof Parameters, SkillsFigure> {
  return {
    name: SKILLS_READ_TOOL,
    icon: SKILLS_ICON,
    label: "Read a skill",
    description:
      "Reads one skill's full instructions by name. A skill is a set of instructions for one kind of task, shipped by a plugin or written by a past conversation. The name and one line are already in the conversation prompt, so this call brings the body, and only when the task matches. Read one before starting the work it describes, and read none when none fits. A name that misses lists the names that exist, and `skills-search` finds a skill by a word inside it. The body arrives with the names it points at and the names that point at it.",
    promptSnippet: "Read a skill's instructions when the task matches its line",
    promptGuidelines: [
      "Follow what a skill says once you have read it.",
      "Read the one skill that matches. A skill is written to be enough on its own.",
    ],
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const shelf = store.shelf();
      const asked = (params.name ?? "").trim().toLowerCase();
      const row = store.open(asked);

      if (row === null) {
        const names = shelf.rows.map((entry) => entry.name);
        const figure: SkillsFigure = figureOf("read", shelf, {
          status: "no-results",
          query: asked,
          names: names.slice(0, KNOWN_NAMES_MAX),
          error: `no skill named "${asked}"`,
        });
        return toolResult(
          `${notFoundOf(asked, figure.names)}${
            names.length > KNOWN_NAMES_MAX
              ? ` …and ${String(names.length - KNOWN_NAMES_MAX)} more; run \`skills-list\`.`
              : ""
          }`,
          figure,
        );
      }

      const figure: SkillsFigure = figureOf("read", shelf, {
        query: row.name,
        pages: [pageOf(row)],
        names: [row.name],
        version: row.version,
      });

      return toolResult(
        readAnswerOf(
          row,
          neighbourhoodOf(row, shelf.rows),
          danglingOf(statedLinksOf(row, shelf.rows)),
        ),
        figure,
      );
    },
  };
}
