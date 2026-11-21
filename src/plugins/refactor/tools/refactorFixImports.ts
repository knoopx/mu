import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import {
  FIX_IMPORTS_MARK,
  FIX_IMPORTS_TOOL,
  REFACTOR_TOOLSET,
} from "../constants";
import { fixImportsAnswerOf } from "../lib/answer";
import { blankFigures, figuresOf, refusedOf } from "../lib/figures";
import {
  limitParam,
  previewParam,
  scopeParam,
  sweepArgsOf,
} from "../lib/params";
import { planFixImports } from "../lib/relocated";
import type { FixImportsDetails } from "../types";

const Parameters = Type.Object({
  scope: scopeParam(),
  limit: limitParam("files"),
  preview: previewParam(" rewrites them"),
});

const blank = (error: string): FixImportsDetails => ({
  ...blankFigures(error),

  scope: "",
  specifiers: 0,
  preview: false,
});

async function execute(
  params: Type.Static<typeof Parameters>,
): Promise<AgentToolResult<FixImportsDetails>> {
  const started = performance.now();

  const preview = params.preview === true;
  const sweep = sweepArgsOf(params);
  const plan = await planFixImports(process.cwd(), sweep);

  if (plan.error !== "") {
    const refused = refusedOf(blank(plan.error), plan, started);
    return toolResult(fixImportsAnswerOf(refused), refused);
  }

  const figure: FixImportsDetails = {
    ...(await figuresOf(plan, preview, started)),

    scope: sweep.scope,
    specifiers: plan.specifiers,
    preview,
  };

  return toolResult(fixImportsAnswerOf(figure), figure);
}

export const refactorFixImportsTool: PluginTool<
  typeof Parameters,
  FixImportsDetails
> = {
  name: FIX_IMPORTS_TOOL,
  toolsets: [REFACTOR_TOOLSET],
  icon: FIX_IMPORTS_MARK,
  label: "Fix import paths after a move",
  description:
    "Points relative import paths at the file they were written for, after that file moved. A path is " +
    "broken when nothing stands where it says — the file is gone, or it is there under another name or " +
    "folder. Each broken path is traced by the name it asks for: the whole tail of the path is matched " +
    "against the files the project holds, and then the last segment alone, and a path with exactly one " +
    "file that fits is rewritten to reach it from where the import stands. A path that fits more than " +
    "one file, or none, is named in the answer and left as it is: this call does not choose between two " +
    "files. Bare package names, aliases and paths already reaching a file are not touched, and a " +
    "rewrite keeps the file's own style — a folder whose imports write `./x.js` goes on writing it.",
  promptSnippet:
    "Rewrite relative import paths that lead nowhere after files moved",
  promptGuidelines: [
    "Run this after moving or renaming files by hand, before running the type check: it fixes the paths, and the check then answers what is left.",
    "A path that could be two files is left to you, with both named — move it yourself rather than hoping the sweep chose right.",
    "`scope` keeps the sweep to the folder you moved things in, which keeps the answer short.",
  ],

  executionMode: "sequential",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return execute(params);
  },
};
