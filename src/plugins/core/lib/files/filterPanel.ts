import type { ComposerPanelRow } from "../../components/composer/Composer";
import { fileFilterRows, type FileFilterCount } from "./filters";

export const FILE_FILTER_TARGET = "fileFilter";

export const FILE_FILTER_CHOOSE = "narrow";

export interface FileListPaneServices {
  counts: readonly FileFilterCount[];

  folderTotal: number;

  filter: string;

  apply(id: string): void;
}

export function fileListPaneServicesOf(file: {
  counts: readonly FileFilterCount[];
  folderTotal: number;
  filter: string;
  applyFilter(id: string): void;
}): FileListPaneServices {
  return {
    counts: file.counts,
    folderTotal: file.folderTotal,
    filter: file.filter,
    apply: (id: string): void => file.applyFilter(id),
  };
}

export function fileFilterPanelRows(
  counts: readonly FileFilterCount[],
  folderTotal: number,
  current: string,
  query: string,
): ComposerPanelRow[] {
  return fileFilterRows(counts, folderTotal, query).map((row) => ({
    kind: "option" as const,
    key: row.id,
    label: row.label,
    icon: row.icon,
    picked: row.id === current,
    figures: [{ text: String(row.count) }],
  }));
}

export function fileFilterStatusText(
  kinds: number,
  folderTotal: number,
): string {
  const kindWord = kinds === 1 ? "filter" : "filters";
  const fileWord = folderTotal === 1 ? "file" : "files";
  return `${kinds} ${kindWord} · ${folderTotal} ${fileWord} in this folder`;
}

export const fileFilterEmptyText = "No filter matches";
