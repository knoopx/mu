import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import { SKILLS_FORGET_TOOL, SKILLS_ICON } from "../constants";
import { forgetAnswerOf } from "../lib/answer";
import {
  figureOf,
  nameParam,
  outcomeErrorOf,
  outcomePageOf,
  outcomeStatusOf,
  outcomeVersionOf,
} from "../lib/params";
import type { SkillStore } from "../lib/store";
import type { SkillsFigure } from "../types";

const Parameters = Type.Object({
  name: nameParam(
    "The skill's name, exactly as the index prints it. It must be a skill the store holds, and not one this build ships.",
  ),
  version: Type.Optional(
    Type.Number({
      description:
        "The version you read. It must still be the current one, so a skill somebody already rewrote is not deleted.",
    }),
  ),
});

export function skillsForgetTool(
  store: SkillStore,
): PluginTool<typeof Parameters, SkillsFigure> {
  return {
    name: SKILLS_FORGET_TOOL,
    icon: SKILLS_ICON,
    label: "Forget a skill",
    description:
      "Drops a written skill when the procedure it describes is wrong, stale, or replaced. Read the skill first, and name the version you read. A delete is not undone, and a skill that changed while you were reading it is reported as a conflict instead of being deleted. A skill this build ships cannot be dropped, because it lives in the plugin's code.",
    promptSnippet: "Drop a written skill whose procedure is wrong or stale",
    promptGuidelines: [
      "Replace a stale skill with `skills-write` and `overwrite: true`. Drop it only when the procedure is no longer worth having.",
      "Do not drop a skill you have not read. A name that sounds stale may be the one that still saves the work.",
    ],
    parameters: Parameters,

    async execute(_toolCallId, params) {
      const shelf = store.shelf();
      const outcome = store.forget(params.name, params.version);

      const figure: SkillsFigure = figureOf("forget", shelf, {
        status: outcomeStatusOf(outcome),
        query: outcome.name,
        names: [outcome.name],
        pages: outcomePageOf(outcome),
        version: outcomeVersionOf(outcome),
        error: outcomeErrorOf(outcome),
      });

      return toolResult(forgetAnswerOf(outcome), figure);
    },
  };
}
