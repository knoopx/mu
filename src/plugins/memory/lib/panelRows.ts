import type {
  ComposerPanelRow,
  ComposerRowFigure,
} from "../../core/components/composer/Composer";
import { relativeAge } from "../../core/lib/utils/time";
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
  figures.push({
    icon: "history",
    text: relativeAge(new Date(concept.updatedAt)),
  });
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
