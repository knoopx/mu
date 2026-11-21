import type { AnswerPart } from "../../core/lib/lenses/types";

export const elidedLine = (dropped: number, printed: number): string =>
  `\u2026 ${String(dropped)} earlier ${dropped === 1 ? "line" : "lines"} (${String(printed)} total)`;

export function budgetPrintedParts(
  parts: readonly AnswerPart[],
  max: number,
): readonly AnswerPart[] {
  const printed = parts.reduce(
    (total, part) => total + (part.kind === "print" ? part.lines.length : 0),
    0,
  );
  if (printed === 0 || printed <= max) return parts;

  let toDrop = printed - max;
  let said = false;
  const out: AnswerPart[] = [];

  for (const part of parts) {
    if (part.kind !== "print") {
      out.push(part);
      continue;
    }
    if (toDrop >= part.lines.length) {
      toDrop -= part.lines.length;
      continue;
    }
    const kept = part.lines.slice(toDrop);
    toDrop = 0;

    out.push({
      kind: "print",
      lines: said ? kept : [elidedLine(printed - max, printed), ...kept],
    });
    said = true;
  }

  return out;
}
