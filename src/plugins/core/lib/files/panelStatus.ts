import { panelStatusText } from "../composer/options";
import { fileFilterLabel, fileFilterNoun } from "./filters";

export interface FilePanelStatus {
  filter: string;

  visible: number;

  total: number;

  query: string;
}

export function filePanelStatusText(status: FilePanelStatus): string {
  const counts = panelStatusText(
    "file",
    status.visible,
    status.total,
    status.query,
  );
  const label = fileFilterLabel(status.filter);
  return label === null ? counts : `${label} · ${counts}`;
}

export const filePanelEmptyText = (filter: string): string =>
  `No ${fileFilterNoun(filter)} in this folder`;
