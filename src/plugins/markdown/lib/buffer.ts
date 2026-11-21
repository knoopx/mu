import {
  appliedOf,
  editText,
  type Edit,
  type EditOutcome,
} from "../../core/lib/utils/edits";
import type { DocumentFigure } from "../types";

export interface Measure {
  lines: number;
  words: number;
  chars: number;
}

export const measureOf = (text: string): Measure => ({
  lines: text === "" ? 0 : text.replace(/\n$/, "").split("\n").length,
  words: text.split(/\s+/).filter((word) => word !== "").length,
  chars: text.length,
});

export const applyChanges = (
  text: string,
  changes: readonly Edit[],
): { text: string; results: EditOutcome[] } =>
  editText(text, changes, "document");

// The whole document, as one answer leaves it. `path` is "" for a document the
// session holds without a file.
export function figureOf(
  text: string,
  changes: readonly EditOutcome[] = [],
  error = "",
  path = "",
): DocumentFigure {
  const measure = measureOf(text);
  const applied = appliedOf(changes);

  return {
    status: error !== "" ? "refused" : text === "" ? "empty" : "shown",
    path,
    text,
    lines: measure.lines,
    words: measure.words,
    chars: measure.chars,
    applied,
    refused: changes.length - applied,
    changes: [...changes],
    error,
  };
}
