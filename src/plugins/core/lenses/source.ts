import type { Lens, LensInput, Stage } from "../lib/lenses/types";
import { MAX_SOURCE_LINES } from "../lib/lenses/budgets";
import { languageOfPath } from "../lib/languages/source";
import { lastStageOf } from "../lib/lenses/command";
import { keptLinesOf } from "../lib/lenses/text";

const PRINTERS: readonly string[] = [
  "cat",
  "bat",
  "head",
  "tail",
  "nl",
  "tac",
  "more",
  "less",
  "sed",
];

const PATH_WORD = /^[A-Za-z0-9_./~@+-]+$/;

function filesOf(args: readonly string[]): string[] {
  const files: string[] = [];
  for (const raw of args) {
    const word = raw.replace(/^['"]|['"]$/g, "");
    if (word === "" || word === "-" || word.startsWith("-")) continue;
    if (word.includes("$") || word.includes("*") || word.includes("?"))
      continue;
    if (!PATH_WORD.test(word)) continue;
    if (languageOfPath(word) === null) continue;
    files.push(word);
  }
  return files;
}

function printedFileOf(input: LensInput): string | null {
  for (const stage of input.shape.stages) {
    if (!PRINTERS.includes(stage.program)) continue;
    const files = filesOf(stage.args);
    if (files.length === 1) return files[0] ?? null;
  }
  return null;
}

const endsAtAPrinter = (shape: LensInput["shape"]): boolean => {
  const last: Stage | null = lastStageOf(shape);
  return last !== null && PRINTERS.includes(last.program);
};

export const sourceLens: Lens = {
  id: "source",
  name: "source",

  rank: 120,

  match(input) {
    if (printedFileOf(input) === null) return 0;
    if (input.lines.length < 3) return 0;

    return Math.min(0.95, 0.65 + (endsAtAPrinter(input.shape) ? 0.2 : 0));
  },

  read(input) {
    const file = printedFileOf(input);
    if (file === null || input.lines.length < 3) return null;

    const kept = keptLinesOf(input.lines, MAX_SOURCE_LINES, "head");

    return {
      caption: "",
      blocks: [{ kind: "quote", text: kept.join("\n"), path: file }],
      consumed: input.lines.length,
    };
  },
};
