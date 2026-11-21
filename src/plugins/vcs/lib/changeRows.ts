import type { Change, GraphNode } from "adwaita-gpuix";
import type { ComposerRowFigure } from "../../core/components/composer/Composer";
import { relativeAge } from "../../core/lib/utils/time";
import { hasNoDescription } from "../constants";
import { bookmarkMark, rowLabel } from "./rowText";

export interface ChangeRowSpec {
  change: Change;
  index: number;

  label: string;
  age: string;

  labelScrolls: boolean;

  figures: ComposerRowFigure[];

  dimmed: boolean;

  picked: boolean;

  node: GraphNode | null;
  prev: GraphNode | null;

  dotStroke?: string;
}

export interface ChangeRowSource {
  graph: readonly GraphNode[];
  bookmarks: Map<string, string[]>;

  currentId: string | null;

  sel: number;

  accent: string;

  markInk: string;
}

export function changeRowIsDimmed(change: Change): boolean {
  return change.immutable || hasNoDescription(change.description);
}

export function bookmarkFigures(
  names: readonly string[],
  markInk: string,
): ComposerRowFigure[] {
  const mark = bookmarkMark(names);
  return mark.length === 0
    ? []
    : [
        {
          icon: "bookmark",
          text: mark,
          ink: "row",
          chip: true,
          glyphColor: markInk,
        },
      ];
}

export function changeRowSpecs(
  rows: readonly Change[],
  source: ChangeRowSource,
): ChangeRowSpec[] {
  return rows.map((change, index) => {
    const picked = change.change_id === source.currentId;
    return {
      change,
      index,
      label: rowLabel(change.description),
      age: relativeAge(change.timestamp),
      labelScrolls: index === source.sel,
      figures: bookmarkFigures(
        source.bookmarks.get(change.change_id) ?? [],
        source.markInk,
      ),
      dimmed: changeRowIsDimmed(change),
      picked,
      node: source.graph[index] ?? null,
      prev: index > 0 ? (source.graph[index - 1] ?? null) : null,
      dotStroke: picked ? source.accent : undefined,
    };
  });
}
