import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { missing, toolResult } from "../../core/lib/agent/toolText";
import { EXTRACT_MARK, EXTRACT_TOOL, REFACTOR_TOOLSET } from "../constants";
import { extractAnswerOf } from "../lib/answer";
import { blankFigures, figuresOf, refusedOf } from "../lib/figures";
import {
  askedSiteOf,
  atParam,
  fileParam,
  nameParam,
  previewParam,
} from "../lib/params";
import { planExtract } from "../lib/extract";
import type { ExtractDetails } from "../types";

const Parameters = Type.Object({
  name: nameParam(" The definition to lift out of its file."),
  file: fileParam(" Needed when the name is declared in more than one file."),
  at: atParam(" The line the read printed for the definition."),
  into: Type.Optional(
    Type.String({
      minLength: 1,
      description:
        "The file the definition moves into, project-relative. Left out, a new file is written beside the old one, named after the definition in kebab-case. The file must not be there yet, and it must be a .ts, .tsx or .js file.",
    }),
  ),
  preview: previewParam(
    " The move is still stated in full, including what the new file would import.",
  ),
});

const blank = (name: string, error: string): ExtractDetails => ({
  ...blankFigures(error),

  name,
  declared_in: "",
  declared_at: 0,
  declared_kind: "",
  into: "",
  carries: [],
  members: false,
  preview: false,
});

async function execute(
  params: Type.Static<typeof Parameters>,
): Promise<AgentToolResult<ExtractDetails>> {
  const started = performance.now();
  const root = process.cwd();

  const name = (params.name ?? "").trim();
  if (name === "")
    return toolResult(
      `Not done: ${missing("name")}`,
      blank(name, missing("name")),
    );

  const preview = params.preview === true;
  const plan = await planExtract(root, {
    name,
    ...askedSiteOf(params),
    into: (params.into ?? "").trim(),
  });

  if (plan.error !== "") {
    const refused = refusedOf(blank(name, plan.error), plan, started);
    return toolResult(extractAnswerOf(refused), refused);
  }

  const figure: ExtractDetails = {
    ...(await figuresOf(plan, preview, started)),

    name,
    declared_in: plan.from,
    declared_at: plan.at,
    declared_kind: plan.kind,
    into: plan.into,
    carries: plan.carries,
    members: false,
    preview,
  };

  return toolResult(extractAnswerOf(figure), figure);
}

export const refactorExtractTool: PluginTool<
  typeof Parameters,
  ExtractDetails
> = {
  name: EXTRACT_TOOL,
  toolsets: [REFACTOR_TOOLSET],
  icon: EXTRACT_MARK,
  label: "Extract a symbol into its own file",
  description:
    "Lifts one definition out of its file into a file of its own, and writes the files. The statement " +
    "holding the definition is cut out of the old file and written into the new one with `export` in " +
    "front of it, so the name is importable. The old file gets an import back for the name when it " +
    "still uses it, and every file that imported the name from the old path is repointed at the new " +
    "one — a list of names is split so the rest of it stays where it was. Anything the definition reads " +
    "that the old file imported comes with it: the new file imports it from the same place, by a path " +
    "rebased for its own folder. A definition that reads something the old file keeps to itself is " +
    "refused, because the move would break it, and so is one standing inside another definition, a " +
    "`export default`, or a statement defining several names at once. A file reaching the name through " +
    "`import * as ns` or `export * from` cannot be repointed by a name, and is named instead. Left " +
    "alone, the new file is written beside the old one and named after the definition; `into` names it, " +
    "and a file already there is refused rather than appended to.",
  promptSnippet:
    "Move a definition into a file of its own and fix the imports that reach it",
  promptGuidelines: [
    "Name the definition, not the file: the read looks the declaration up by name, and asks for `file` or `at` when the name is shared.",
    "When the call refuses because the definition reads a private helper, export that helper in the old file and ask again, or leave the definition where it stands.",
    "`preview` first on a name many files import: the answer lists every file the move would rewrite and the imports it would carry.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return execute(params);
  },
};
