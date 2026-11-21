// A rewrite never builds a new file out of strings. It collects byte ranges,
// sorts them, refuses a range that stands on another, and applies what is left
// in one pass. That is the one place the offset arithmetic lives.

export interface Range {
  start: number;
  end: number;
}

export interface TextEdit extends Range {
  text: string;
  why: string;
}

export type Applied =
  | { ok: true; text: string; applied: number }
  | { ok: false; error: string };

export const edit = (
  start: number,
  end: number,
  text: string,
  why = "",
): TextEdit => ({ start, end, text, why });

export const range = (start: number, end: number): Range => ({ start, end });

export const overlaps = (left: Range, right: Range): boolean =>
  left.start < right.end && right.start < left.end;

export function applyEdits(text: string, edits: readonly TextEdit[]): Applied {
  const wanted = edits
    .filter((one) => one.text !== text.slice(one.start, one.end))
    .sort((left, right) =>
      left.start !== right.start
        ? left.start - right.start
        : left.end - right.end,
    );

  for (let at = 1; at < wanted.length; at++) {
    const previous = wanted[at - 1] as TextEdit;
    const next = wanted[at] as TextEdit;
    if (overlaps(previous, next))
      return {
        ok: false,
        error:
          "two changes stand on the same text: " +
          `${previous.why === "" ? `${String(previous.start)}-${String(previous.end)}` : previous.why}` +
          " and " +
          `${next.why === "" ? `${String(next.start)}-${String(next.end)}` : next.why}`,
      };
  }

  let out = "";
  let at = 0;
  for (const one of wanted) {
    if (one.start < at)
      return {
        ok: false,
        error: "a change reached behind one already written",
      };
    out += text.slice(at, one.start);
    out += one.text;
    at = one.end;
  }
  out += text.slice(at);

  return { ok: true, text: out, applied: wanted.length };
}

// The whole line a statement stands on, so removing it leaves no gap behind.
export function wholeLine(text: string, place: Range): Range {
  const lineStart = text.lastIndexOf("\n", Math.max(place.start - 1, 0)) + 1;
  const start = /^\s*$/u.test(text.slice(lineStart, place.start))
    ? lineStart
    : place.start;

  let end = place.end;
  while (end < text.length && (text[end] === " " || text[end] === "\r")) end++;
  if (text[end] === "\n") end += 1;

  return { start, end };
}

// Where an inserted line goes: after the last import the file holds, or at the
// first line of code after any leading comment or directive.
export function importAnchor(text: string, lastImportEnd: number): number {
  if (lastImportEnd > 0) {
    const after = wholeLine(text, range(lastImportEnd, lastImportEnd));
    return Math.min(after.end, text.length);
  }
  return 0;
}
