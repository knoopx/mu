import type {
  ComposerPanelRow,
  ComposerRowFigure,
} from "../../core/components/composer/Composer";
import { relativeAge } from "../../core/lib/utils/time";
import { READ_ONLY_ICON } from "../constants";
import { isBuiltinPage } from "./builtin";
import { kindIcon } from "./kinds";
import type { Concept } from "../types";

// A row's figures are one run, in this order, and a figure a record does not
// state is simply not there.
function figuresOf(
  concept: Concept,
  links: Map<string, number>,
): ComposerRowFigure[] {
  const figures: ComposerRowFigure[] = [];
  const tied = links.get(concept.name) ?? 0;
  if (tied > 0) figures.push({ icon: "hub", text: String(tied) });
  // A built-in page was never written down, so it has no last change to date:
  // its code has no clock, and an age would be the date of 1970. What it says
  // instead, in the same column, is that this window only reads it.
  figures.push(
    isBuiltinPage(concept)
      ? { icon: READ_ONLY_ICON, text: "" }
      : { icon: "history", text: relativeAge(new Date(concept.updatedAt)) },
  );
  return figures;
}

export function memoryPanelRows(
  concepts: readonly Concept[],
  links: Map<string, number>,
): ComposerPanelRow[] {
  return concepts.map((concept) => ({
    kind: "option" as const,
    key: concept.name,
    label: concept.name,

    icon: kindIcon(concept.kind),

    figures: figuresOf(concept, links),
  }));
}
