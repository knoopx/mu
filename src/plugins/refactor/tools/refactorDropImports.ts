import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import {
  DROP_IMPORTS_MARK,
  DROP_IMPORTS_TOOL,
  REFACTOR_TOOLSET,
} from "../constants";
import { dropImportsAnswerOf } from "../lib/answer";
import { blankFigures, figuresOf, refusedOf } from "../lib/figures";
import {
  fileParam,
  limitParam,
  previewParam,
  scopeParam,
  sweepArgsOf,
} from "../lib/params";
import { planDropImports } from "../lib/unused";
import type { DropImportsDetails } from "../types";

const Parameters = Type.Object({
  file: fileParam(" Only that file is swept."),
  scope: scopeParam(),
  limit: limitParam("files"),
  preview: previewParam(" removes them"),
});

const blank = (error: string): DropImportsDetails => ({
  ...blankFigures(error),

  scope: "",
  bindings: 0,
  preview: false,
});

async function execute(
  params: Type.Static<typeof Parameters>,
): Promise<AgentToolResult<DropImportsDetails>> {
  const started = performance.now();

  const preview = params.preview === true;
  const sweep = sweepArgsOf(params);
  const plan = await planDropImports(process.cwd(), {
    file: (params.file ?? "").trim(),
    ...sweep,
  });

  if (plan.error !== "") {
    const refused = refusedOf(blank(plan.error), plan, started);
    return toolResult(dropImportsAnswerOf(refused), refused);
  }

  const figure: DropImportsDetails = {
    ...(await figuresOf(plan, preview, started)),

    scope: sweep.scope,
    bindings: plan.bindings,
    preview,
  };

  return toolResult(dropImportsAnswerOf(figure), figure);
}

export const refactorDropImportsTool: PluginTool<
  typeof Parameters,
  DropImportsDetails
> = {
  name: DROP_IMPORTS_TOOL,
  toolsets: [REFACTOR_TOOLSET],
  icon: DROP_IMPORTS_MARK,
  label: "Drop unused imports",
  description:
    "Takes import bindings no part of their own file spells again, and writes the files. A binding " +
    "counts as used when the name stands anywhere else in the file — a call, a type position, a " +
    "decorator, a JSX element, or a bare `export { name }` that hands it on — so a type-only import " +
    "that only appears in an annotation is kept. When a line brings in several names and only some are " +
    "unused, the line stays and the unused names are cut out of it; when all of them are unused, the " +
    'line goes. A bare `import "./side-effect"` is never touched, and neither is a line that names ' +
    'another module\'s definitions (`export { x } from "./y"`), because none of those is a local of the ' +
    "file. Nothing is written unless the changed text parses as cleanly as the text it came from.",
  promptSnippet: "Remove import bindings the file never uses",
  promptGuidelines: [
    "This is a sweep of unused names, not of unused modules: `code-dead-code` answers which files and exports nobody reaches.",
    "A name this read cannot see — one reached through a string, a registry, or another file — still counts as unused here, so sweep a folder at a time and let the checks run.",
    "`preview` first on a whole project: the answer lists the bindings and the lines that would go.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return execute(params);
  },
};
