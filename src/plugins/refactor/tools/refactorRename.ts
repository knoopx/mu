import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { missing, toolResult } from "../../core/lib/agent/toolText";
import { RENAME_MARK, RENAME_TOOL, REFACTOR_TOOLSET } from "../constants";
import { renameAnswerOf } from "../lib/answer";
import { blankFigures, figuresOf, refusedOf } from "../lib/figures";
import {
  askedSiteOf,
  atParam,
  fileParam,
  nameParam,
  previewParam,
  scopeParam,
  toParam,
} from "../lib/params";
import { planRename } from "../lib/rename";
import type { RenameDetails } from "../types";

const Parameters = Type.Object({
  name: nameParam(""),
  to: toParam(),
  file: fileParam(
    " Needed when the name is declared in more than one file, or when a name you mean is a local one.",
  ),
  at: atParam(" The line the read printed for the definition."),
  members: Type.Optional(
    Type.Boolean({
      description:
        "Also rewrite the member spellings of the name: `.name`, `name:` in an object, and a method or field named `name`. No type check stands behind these, so every member spelling in the files read is rewritten. A member definition implies it.",
    }),
  ),
  scope: scopeParam(),
  preview: previewParam(
    " The plan is still stated in full, with every spelling held back.",
  ),
});

const blank = (name: string, to: string, error: string): RenameDetails => ({
  ...blankFigures(error),

  name,
  to,
  declared_in: "",
  declared_at: 0,
  declared_kind: "",
  scope: "",
  members: false,
  preview: false,
});

async function execute(
  params: Type.Static<typeof Parameters>,
): Promise<AgentToolResult<RenameDetails>> {
  const started = performance.now();
  const root = process.cwd();

  const name = (params.name ?? "").trim();
  const to = (params.to ?? "").trim();
  if (name === "")
    return toolResult(
      `Not done: ${missing("name")}`,
      blank(name, to, missing("name")),
    );
  if (to === "")
    return toolResult(
      "Not done: no new name was given",
      blank(name, to, "no new name was given"),
    );

  const preview = params.preview === true;
  const plan = await planRename(root, {
    name,
    to,
    ...askedSiteOf(params),
    members: params.members === true,
    scope: (params.scope ?? "").trim(),
  });

  if (plan.error !== "") {
    const refused = refusedOf(blank(name, to, plan.error), plan, started);
    return toolResult(renameAnswerOf(refused), refused);
  }

  const figure: RenameDetails = {
    ...(await figuresOf(plan, preview, started)),

    name,
    to,
    declared_in: plan.chosen?.file ?? "",
    declared_at: plan.chosen?.at ?? 0,
    declared_kind: plan.chosen?.kind ?? "",
    scope: plan.scopeNote,
    members: plan.members,
    preview,
  };

  return toolResult(renameAnswerOf(figure), figure);
}

export const refactorRenameTool: PluginTool<typeof Parameters, RenameDetails> =
  {
    name: RENAME_TOOL,
    toolsets: [REFACTOR_TOOLSET],
    icon: RENAME_MARK,
    label: "Rename a name",
    description:
      "Renames one definition everywhere the project spells it, and writes the files. The read finds " +
      "the definition by name: a name declared once needs nothing else, and a name declared more than " +
      "once needs `file` or `at` to say which one. Every spelling that reaches it is rewritten — the " +
      "definition itself, calls, reads, writes, type positions, and the name an `import { name }` or " +
      "`export { name } from` line brings in. A name a file keeps to itself is rewritten inside that " +
      "file only, and a definition nested in another one only inside that definition, so an unrelated " +
      "local of the same name is never touched. A file that declares the name itself is left alone and " +
      "named in the answer, and so is an import that reaches a different module declaring the same name. " +
      "`members` also rewrites `.name`, `name:` and a method or field named `name`, which no type check " +
      "behind this read can tell apart; renaming a member implies it. A shorthand `{ name }`, which " +
      "names a property and a local at once, is never rewritten and is listed instead. Nothing is " +
      "written unless the changed text parses as cleanly as the text it came from, and a file that fails " +
      "that bar is named rather than left broken. This rewrites .ts, .tsx and .js files: other " +
      "languages are listed, not touched.",
    promptSnippet: "Rename a name across the whole project",
    promptGuidelines: [
      "Ask `symbols-references` first when the name is shared, then name the file or line with `file` or `at` so the rewrite knows which definition you mean.",
      "Read the answer's held-back list instead of assuming a clean rename: a shorthand, a member spelling or another module's same-named definition sits there.",
      "Use `preview` before a rename that reaches many files, and let the app's checks run on what the write touched.",
    ],

    executionMode: "sequential",
    parameters: Parameters,

    async execute(_toolCallId, params) {
      return execute(params);
    },
  };
