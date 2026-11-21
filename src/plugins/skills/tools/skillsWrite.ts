import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  REASON_MAX,
  RELATED_LIMIT,
  SKILLS_ICON,
  SKILLS_WRITE_TOOL,
  SKILL_BODY_MAX,
  SUMMARY_MAX,
} from "../constants";
import { writeAnswerOf } from "../lib/answer";
import {
  figureOf,
  nameParam,
  outcomeErrorOf,
  outcomePageOf,
  outcomeStatusOf,
  outcomeVersionOf,
  pageOf,
} from "../lib/params";
import type { SkillStore } from "../lib/store";
import type { SkillsFigure } from "../types";

const Parameters = Type.Object({
  name: nameParam(
    "The skill's name: one lower-case word in kebab case. Later reads ask for this name.",
  ),
  description: Type.String({
    description: `One line saying when to read this skill. The index shows this and nothing else, so a line that says nothing means the page is never opened. Maximum ${String(SUMMARY_MAX)} characters.`,
  }),
  body: Type.String({
    description: `The instructions in markdown. Write the steps, the order they go in, and the mistakes to avoid. Maximum ${String(SKILL_BODY_MAX)} characters.`,
  }),
  reason: Type.String({
    description: `Why keeping this saves the next conversation the work. The panel prints it beside the page, and a reader prunes by it. Maximum ${String(REASON_MAX)} characters.`,
  }),
  overwrite: Type.Optional(
    Type.Boolean({
      description:
        "Replace the skill already held under this name. Without it, an existing name is refused.",
    }),
  ),
  version: Type.Optional(
    Type.Number({
      description:
        "The version you read. It must still be the current one, so two conversations cannot overwrite each other.",
    }),
  ),
  related: Type.Optional(
    Type.Array(nameParam("A skill this is read with"), {
      maxItems: RELATED_LIMIT,
      description: `The other skills this one should be read with, by name. Up to ${String(RELATED_LIMIT)}. A name that does not exist yet is allowed, and is reported as a dangling reference when the set is read.`,
    }),
  ),
});

export function skillsWriteTool(
  store: SkillStore,
): PluginTool<typeof Parameters, SkillsFigure> {
  return {
    name: SKILLS_WRITE_TOOL,
    icon: SKILLS_ICON,
    label: "Write a skill",
    description:
      "Writes a skill, which is a set of instructions for one kind of task. The next conversation sees it in its index. Record a procedure that was expensive to work out and will be needed again: the steps, their order, the traps, and the reason it is worth keeping. A fact about this project is not a skill, so store it with `memory-add` instead. A skill this build ships cannot be replaced, so write a new name for it.",
    promptSnippet:
      "Write a skill for a procedure that was expensive to work out",
    promptGuidelines: [
      "A skill is for how to do a task. The memory store is for what is true about this project. Keep them apart.",
      "Write one after the procedure has been proved, and not before.",
      "An answer of `conflict` or `rejected` means nothing was written. The answer says why, and names the version to read.",
    ],
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const shelf = store.shelf();
      const outcome = store.write({
        name: params.name,
        description: params.description,
        body: params.body,
        reason: params.reason,
        overwrite: params.overwrite,
        version: params.version,
        related: params.related ?? [],
      });

      const page =
        outcome.status === "written" ? store.find(outcome.name) : null;

      const figure: SkillsFigure = figureOf("write", shelf, {
        status: outcomeStatusOf(outcome),
        query: outcome.name,
        names: [outcome.name],
        pages: page === null ? outcomePageOf(outcome) : [pageOf(page)],
        version: outcomeVersionOf(outcome),
        error: outcomeErrorOf(outcome),
      });

      return toolResult(writeAnswerOf(outcome), figure);
    },
  };
}
