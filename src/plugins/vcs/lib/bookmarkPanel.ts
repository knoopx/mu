import { nameCandidates } from "adwaita-gpuix";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";

export const BOOKMARK_TARGET = "bookmark";

export const BOOKMARK_CHOOSE = "bookmark";

export const BOOKMARK_DELETE = "forget";

export const BOOKMARK_EMPTY_TEXT = "Type a name to create one";

export function bookmarkPanelRows(
  names: readonly string[],
  query: string,
  onSelectedChange: readonly string[],
): ComposerPanelRow[] {
  return nameCandidates(names, query).map((name) => {
    const create = !names.includes(name);
    return {
      kind: "option" as const,
      key: name,
      label: name,
      icon: create ? ("plus" as const) : ("bookmark" as const),
      picked: onSelectedChange.includes(name),
      figures: create
        ? [{ text: "new bookmark", ink: "row" as const, chip: true }]
        : [],
    };
  });
}

export function bookmarkStatusText(
  names: number,
  shortChangeId: string,
): string {
  return `${names} ${names === 1 ? "bookmark" : "bookmarks"} · writing on ${shortChangeId}`;
}
