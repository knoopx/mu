import {
  detailFlag,
  detailNumber,
  detailText,
  detailsAs,
} from "../agent/toolDetails";

export interface Edit {
  find: string;
  replace: string;
}

export interface EditOutcome {
  find: string;

  replace: string;

  applied: boolean;

  count: number;

  reason: string;
}

export interface RefusalWords {
  empty: string;

  absent: string;

  multiple: (count: number) => string;
}

export function countOf(text: string, find: string): number {
  if (find === "" || !text.includes(find)) return 0;

  let at = 0;
  let count = 0;
  for (;;) {
    const found = text.indexOf(find, at);
    if (found < 0) return count;
    count += 1;
    at = found + find.length;
  }
}

export function applyEdits(
  text: string,
  edits: readonly Edit[],
  words: RefusalWords,
): { text: string; results: EditOutcome[] } {
  let current = text;
  const results: EditOutcome[] = [];

  for (const edit of edits) {
    const find = edit.find;

    if (find === "") {
      results.push({
        find,
        replace: edit.replace,
        applied: false,
        count: 0,
        reason: words.empty,
      });
      continue;
    }

    const count = countOf(current, find);
    if (count !== 1) {
      results.push({
        find,
        replace: edit.replace,
        applied: false,
        count,
        reason: count === 0 ? words.absent : words.multiple(count),
      });
      continue;
    }

    current = current.replace(find, () => edit.replace);
    results.push({
      find,
      replace: edit.replace,
      applied: true,
      count,
      reason: "",
    });
  }

  return { text: current, results };
}

/** The words a refusal answers with, naming the text the change was looked for in. */
export const refusalWords = (where: string): RefusalWords => ({
  empty: "names no text to find",
  absent: `not found in the ${where}`,
  multiple: (count) =>
    `found ${String(count)} times — the text has to stand in one place`,
});

/** Applies the changes to the text, answering with the new text and one result each. */
export function editText(
  text: string,
  changes: readonly Edit[],
  where: string,
): { text: string; results: EditOutcome[] } {
  const moved = applyEdits(text, changes, refusalWords(where));
  return { text: moved.text, results: moved.results };
}

export function outcomeOf(value: unknown): EditOutcome | null {
  const raw = detailsAs<{
    find?: unknown;
    replace?: unknown;
    applied?: unknown;
    count?: unknown;
    reason?: unknown;
  }>(value);
  if (raw === null) return null;

  return {
    find: detailText(raw.find),
    replace: detailText(raw.replace),
    applied: detailFlag(raw.applied, false),
    count: detailNumber(raw.count),
    reason: detailText(raw.reason),
  };
}

export const appliedOf = (results: readonly EditOutcome[]): number =>
  results.filter((result) => result.applied).length;

export const refusedOf = (results: readonly EditOutcome[]): number =>
  results.length - appliedOf(results);

export const firstReasonOf = (results: readonly EditOutcome[]): string =>
  results.find((result) => !result.applied)?.reason ?? "nothing to change";
