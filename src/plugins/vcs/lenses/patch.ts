import type { Lens, LensInput } from "../../core/lib/lenses/types";
import { counted, partsLine } from "../../core/lib/agent/toolText";
import { commandWordsOf } from "../../core/lib/lenses/command";

const DIFF_HEAD = /^diff --git a\/.+ b\/\S+/;

const HUNK = /^@@+ [-+]/;

const FROM_LINE = /^--- [^ \t]+(?:\t.*)?$/;
const TO_LINE = /^\+\+\+ [^ \t]+(?:\t.*)?$/;

const BLOCK_LINE =
  /^(?:index |old mode |new mode |new file |deleted file |similarity |rename (?:from|to) |copyright |\?\?\? )/;

function hunkBody(line: string): boolean {
  return line === "" || /^[ +\-\\]/.test(line);
}

function patchLine(line: string): boolean {
  return (
    hunkBody(line) ||
    BLOCK_LINE.test(line) ||
    HUNK.test(line) ||
    DIFF_HEAD.test(line) ||
    FROM_LINE.test(line) ||
    TO_LINE.test(line)
  );
}

const HIT_LINE = /^[^\s:][^:\n]*?:\d+[:\t]/;

const changed = (line: string): boolean =>
  /^[-+][^+-]/.test(line) && !/^[-+][-+\s|]*$/.test(line);

const sidesAdjacent = (lines: readonly string[]): boolean =>
  lines.some(
    (line, index) =>
      FROM_LINE.test(line) && TO_LINE.test(lines[index + 1] ?? ""),
  );

const hunksOpenBodies = (lines: readonly string[]): boolean =>
  lines.some(
    (line, index) =>
      HUNK.test(line) &&
      (changed(lines[index + 1] ?? "") || changed(lines[index + 2] ?? "")),
  );

const PATCH_COMMANDS: readonly string[] = [
  "git diff",
  "git show",
  "git log",
  "jj diff",
  "jj show",
  "jj log",
  "diff",
];

const patchCommands = (input: LensInput): boolean =>
  commandWordsOf(input.shape).some((word) => PATCH_COMMANDS.includes(word));

export const patchLens: Lens = {
  id: "patch",
  name: "patch",

  rank: 10,

  match(input) {
    const first = input.lines[0]?.trim() ?? "";
    if (DIFF_HEAD.test(first)) return 0.95;

    if (input.lines.slice(0, 8).some((line) => HIT_LINE.test(line))) return 0;
    const paired = sidesAdjacent(input.lines);
    const bodies = hunksOpenBodies(input.lines);
    if (!paired && !bodies) return 0;

    if (!input.lines.some((line) => changed(line))) return 0;

    const seen = input.lines.some((line) => DIFF_HEAD.test(line));
    const base = seen ? 0.8 : 0.6;
    return patchCommands(input) ? Math.min(0.95, base + 0.1) : base;
  },

  read(input) {
    let end = 0;
    let heads = 0;
    let sides = 0;
    let added = 0;
    let removed = 0;
    let hunks = 0;

    while (end < input.lines.length) {
      const line = input.lines[end] ?? "";
      if (end > 0 && !patchLine(line)) break;
      if (DIFF_HEAD.test(line)) heads += 1;
      else if (FROM_LINE.test(line)) sides += 1;
      else if (HUNK.test(line)) hunks += 1;
      else if (BLOCK_LINE.test(line) || TO_LINE.test(line)) {
      } else if (line.startsWith("+")) added += 1;
      else if (line.startsWith("-")) removed += 1;
      end += 1;
    }
    if (end < 2) return null;

    const files = heads > 0 ? heads : sides;

    const caption = partsLine(
      files === 0 ? "" : counted(files, "file"),
      hunks === 0 ? "" : counted(hunks, "hunk"),
      added === 0 ? "" : `+${String(added)}`,
      removed === 0 ? "" : `\u2212${String(removed)}`,
    );

    return {
      caption,

      blocks: [
        {
          kind: "patch",
          patch: input.lines.slice(0, end).join("\n"),
          fileHeader: true,
        },
      ],
      consumed: end,
    };
  },
};
