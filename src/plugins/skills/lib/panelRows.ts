import type { IconName } from "adwaita-gpuix";
import type {
  ComposerPanelRow,
  ComposerPreviewSpec,
  ComposerRowFigure,
} from "../../core/components/composer/Composer";
import { relativeAge } from "../../core/lib/utils/time";
import { NEIGHBOURS_SHOWN, PANEL_PREVIEW_LINES } from "../constants";
import type { SkillNeighbour, SkillRow } from "../types";

const markOf = (row: SkillRow): IconName =>
  row.origin === "build" ? "extension" : "article";

const tiesFigure = (ties: number): ComposerRowFigure | null =>
  ties === 0 ? null : { icon: "hub", text: String(ties) };

// One run per row: the counts a page states, in this order, and a shipped page
// states only how many pages name it.
function figuresOf(
  row: SkillRow,
  ties: Map<string, number>,
): ComposerRowFigure[] {
  const figures: ComposerRowFigure[] = [];
  const tied = tiesFigure(ties.get(row.name) ?? 0);
  if (row.origin !== "build")
    figures.push({ icon: "visibility", text: String(row.accessCount) });
  if (tied !== null) figures.push(tied);
  if (row.origin !== "build")
    figures.push({
      icon: "history",
      text: relativeAge(new Date(row.updatedAt)),
    });
  return figures;
}

export function skillPanelRows(
  rows: readonly SkillRow[],
  ties: Map<string, number>,
): ComposerPanelRow[] {
  return rows.map((row) => ({
    kind: "option" as const,
    key: row.name,
    label: row.name,

    icon: markOf(row),

    figures: figuresOf(row, ties),
  }));
}

export function graphLinesOf(
  row: SkillRow,
  neighbours: readonly SkillNeighbour[] = [],
  dangling: readonly string[] = [],
): string[] {
  return [
    ...(row.origin === "written" ? [`kept because: ${row.reason}`] : []),
    ...neighbours
      .slice(0, NEIGHBOURS_SHOWN)
      .map(
        (neighbour) =>
          `read with: ${neighbour.direction === "out" ? "→" : "←"} ${neighbour.page.name}${
            neighbour.kind === "mention" ? " (named in its text)" : ""
          }`,
      ),
    ...(dangling.length === 0
      ? []
      : [
          `points at a skill this session does not carry: ${dangling.join(", ")}`,
        ]),
  ];
}
