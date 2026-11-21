import type { Segment } from "../../core/lib/lenses/types";
import { linesOf } from "../../core/lib/lenses/text";

const HARNESS_NOTE =
  /^\[Showing (?:lines \d+-\d+ of \d+(?: \([^)]*\))?|last [^(]+ of line \d+ \(line is [^)]*\))\. Full output: .+\]$/;

const PATCH_SIDE = /^-{3,}[ \t]/;
const PATCH_OTHER = /^\+{3,}[ \t]/;
const PATCH_SIDE_NAMED = /^-{3,}[ \t]+(?:[ab]\/|\/dev\/null)/;

export const isRuleOfMarks = (line: string): boolean =>
  /^(?:[-=~*_]{2,}|#{3,})$/.test(line.trim());

// A rule of marks thick enough to close a block. Two marks are not enough:
// a context search prints `--` between its own groups, and those groups are
// one block. This is the line a reading has to stop at, and the line the scan
// starts again after.
export const isBlockRule = (line: string): boolean =>
  /^([-=~*_])\1{2,}$/.test(line.trim()) || /^#{3,}$/.test(line.trim());

const SANDWICH_RULE = /^([-=*_~]{2,}|#{3,})[ \t]+(.{1,60}?)[ \t]+\1$/;

const SANDWICH_RULE_TIGHT =
  /^([-=*_~]{3,}|#{3,})([^-=*_~#\s](?:.{0,56}?[^-=*_~#\s])?)\1$/;

const NAMED_RULE = /^([-=*_~]{2,}|#{3,})[ \t]+(.{1,60}?)$/;

export function ruleLabelOf(line: string, next: string = ""): string | null {
  const bare = line.trim();
  if (bare === "" || bare.length > 80) return null;
  if (
    PATCH_SIDE_NAMED.test(bare) ||
    (PATCH_SIDE.test(bare) && PATCH_OTHER.test(next.trim()))
  )
    return null;
  const sandwich = SANDWICH_RULE.exec(bare);
  const named =
    sandwich ?? SANDWICH_RULE_TIGHT.exec(bare) ?? NAMED_RULE.exec(bare);
  if (named === null) return null;

  const label = (named[2] ?? "").trim();
  if (!/[\p{L}\p{N}]/u.test(label)) return null;
  return label;
}

const STATUS_LINE =
  /^Command (?:exited with code \d+|terminated without an exit code|aborted|timed out after [\d.]+ seconds)$/;

export function harnessNoteOf(lines: readonly string[]): {
  note: string;
  status: string;
  kept: readonly string[];
} {
  const kept = [...lines];
  let note = "";
  let status = "";
  for (;;) {
    while (kept.length > 0 && (kept[kept.length - 1] ?? "").trim() === "")
      kept.pop();
    const last = (kept[kept.length - 1] ?? "").trim();
    if (last === "") break;

    if (note === "" && HARNESS_NOTE.test(last)) {
      note = last;
      kept.pop();
      continue;
    }
    if (status === "" && STATUS_LINE.test(last)) {
      status = last;
      kept.pop();
      continue;
    }
    break;
  }
  return { note, status, kept };
}

export const commandWordsOf = (
  text: string,
): {
  note: string;
  status: string;
  text: string;
} => {
  const { note, status, kept } = harnessNoteOf(linesOf(text));
  return { note, status, text: kept.join("\n") };
};

export function segmentsOf(lines: readonly string[]): Segment[] {
  const segments: Segment[] = [];
  let label = "";
  let run: string[] = [];

  const close = (): void => {
    if (run.length > 0) segments.push({ label, lines: run });
    run = [];
  };

  let last = lines.length - 1;
  while (last >= 0 && (lines[last] ?? "").trim() === "") last -= 1;

  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at] ?? "";
    const rule = at < last ? ruleLabelOf(line, lines[at + 1] ?? "") : null;
    if (rule !== null) {
      close();
      label = rule;
      continue;
    }
    run.push(line);
  }
  close();
  return segments;
}

export function segmentsOfText(text: string): {
  segments: Segment[];
  note: string;
  status: string;
} {
  const { note, status, kept } = harnessNoteOf(linesOf(text));
  return { segments: segmentsOf(kept), note, status };
}
