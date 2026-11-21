import { headerLineOf } from "../lib/agent/toolPreview";
import type { ToolPaintRow } from "../lib/ui/toolRowPaint";
import type {
  CallRule,
  CallShape,
  LensBlock,
  LensInput,
  LensReading,
} from "../lib/lenses/types";
import { argTextOf } from "../lib/lenses/call";
import { EMPTY_SHAPE } from "../lib/lenses/command";
import { addressOf, pathOfAddress, searchLens } from "./search";
import { linesOf } from "../lib/lenses/text";
import {
  allOf,
  answeredAPicture,
  toolNamed,
  unless,
} from "../lib/lenses/match";
import { cutNotesOf } from "./notices";
import { nothingToRead, stoppedReadingOf } from "./stopped";
import {
  answerRootOf,
  oneFileOf,
  rootedPathOf,
  type AnswerRoot,
} from "./roots";

const NO_MATCHES = /^No matches found\b/;

const NOTICE = /^\[.+\]$/;

const offeredOf = (call: CallShape): LensInput => ({
  command: "",
  shape: EMPTY_SHAPE,
  label: "",
  lines: linesOf(call.output),
});

const patternOf = (call: CallShape): string =>
  argTextOf(call, "pattern").trim();

const whereOf = (root: AnswerRoot): string =>
  root.scope === "(cwd)" ? "" : `in ${root.scope}`;

const printedFilesOf = (rows: readonly ToolPaintRow[]): string[] =>
  rows.map((row) => pathOfAddress(row.secondary)).filter((name) => name !== "");

// The answer printed paths relative to where it looked. Put the folder it
// looked in back in front of the path, and keep the line that closes the
// address, so a row still reads `path/to/file.py:26` and still opens there.
function placedRow(
  row: ToolPaintRow,
  root: AnswerRoot,
  single: string | null,
): ToolPaintRow {
  const printed = pathOfAddress(row.secondary);
  if (printed === "") return row;
  const placed = single ?? rootedPathOf(root, printed);
  const line = row.file?.line ?? 0;

  if (placed === "")
    return {
      ...row,
      secondary: addressOf(printed, line),
      ...(row.file === undefined
        ? {}
        : { file: { path: "", ...(line === 0 ? {} : { line }) } }),
    };
  return {
    ...row,
    secondary: addressOf(placed, line),
    ...(row.file === undefined
      ? {}
      : { file: { path: placed, ...(line === 0 ? {} : { line }) } }),
  };
}

function hitsOf(call: CallShape): {
  reading: LensReading;
  root: AnswerRoot;
  blocks: LensBlock[];
} | null {
  const reading = searchLens.read(offeredOf(call));
  if (reading === null) return null;

  const root = answerRootOf(call);
  const blocks: LensBlock[] = reading.blocks.map((block) =>
    block.kind !== "rows"
      ? block
      : {
          ...block,
          rows: block.rows.map((row) =>
            placedRow(
              row,
              root,
              oneFileOf(root, call, printedFilesOf(block.rows)),
            ),
          ),
        },
  );

  const rest = linesOf(call.output)
    .slice(reading.consumed)
    .filter((line) => line.trim() !== "" && !NOTICE.test(line.trim()));
  if (rest.length > 0) blocks.push({ kind: "print", text: rest.join("\n") });

  return { reading, root, blocks };
}

function figuresOf(
  call: CallShape,
  found: { reading: LensReading; root: AnswerRoot },
): string[] {
  return [
    whereOf(found.root),
    found.reading.caption,
    ...cutNotesOf(call.details),
  ];
}

export const searchRule: CallRule = {
  id: "search-output",
  name: "search hits",

  tools: ["grep"],

  match: allOf(toolNamed("grep"), unless(answeredAPicture)),

  read(call) {
    if (call.phase !== "done") return nothingToRead();

    if (call.status !== "ok") return stoppedReadingOf(call);
    if (NO_MATCHES.test(call.output.trim())) return nothingToRead();

    const found = hitsOf(call);
    return found === null ? null : { statement: "", blocks: found.blocks };
  },

  preview(call) {
    const pattern = patternOf(call);
    const root = answerRootOf(call);
    const scope = pattern === "" ? root.scope : pattern;

    if (call.phase !== "done") return headerLineOf(scope, [whereOf(root)]);
    if (call.status !== "ok")
      return headerLineOf(scope, [whereOf(root), "failed"]);
    if (NO_MATCHES.test(call.output.trim()))
      return headerLineOf(scope, [whereOf(root), "no matches"]);

    const found = hitsOf(call);
    if (found === null) return null;
    return headerLineOf(scope, figuresOf(call, found));
  },
};
