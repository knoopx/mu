import { useCallback, useMemo, useState } from "react";
import type { EventPayload } from "@gpuix/native";
import {
  ALL_FILES,
  filterCountOf,
  type FileFilterCount,
} from "../lib/files/filters";
import { fileFolderFigures, fileRows } from "../lib/files/fileList";
import {
  filePanelEmptyText,
  filePanelStatusText,
} from "../lib/files/panelStatus";
import { filePanelTakesKey, FILE_PANEL_HINTS } from "../lib/files/shortcuts";
import { keyOf, modsOf } from "../lib/ui/keyEvents";
import type { ComposerTarget } from "../lib/composer/mode";
import type { ComposerPanelRow } from "../components/composer/Composer";
import { FILE_FILTER_TARGET } from "../lib/files/filterPanel";

export interface FilePanelOptions {
  cwd: string;

  open: boolean;

  query: string;

  descend(target: ComposerTarget): void;
}

export interface FilePanelApi {
  filter: string;

  counts: readonly FileFilterCount[];

  total: number;

  folderTotal: number;

  rows: ComposerPanelRow[];
  statusText: string;
  emptyText: string;

  keys: typeof FILE_PANEL_HINTS;

  applyFilter(id: string): void;

  runKey(event: EventPayload): boolean;
}

const NO_FIGURES = { total: 0, counts: [] as readonly FileFilterCount[] };

export function useFilePanel(options: FilePanelOptions): FilePanelApi {
  const { cwd, open, query, descend } = options;

  const [filter, setFilter] = useState(ALL_FILES);

  const figures = useMemo(
    () => (open ? fileFolderFigures(cwd) : NO_FIGURES),
    [cwd, open],
  );

  const rows = useMemo(
    () => (open ? fileRows(cwd, filter, query) : []),
    [cwd, filter, query, open],
  );

  const applyFilter = useCallback((id: string): void => {
    setFilter(id);
  }, []);

  const runKey = useCallback(
    (event: EventPayload): boolean => {
      if (!filePanelTakesKey(keyOf(event), modsOf(event))) return false;
      descend(FILE_FILTER_TARGET);
      return true;
    },
    [descend],
  );

  const total = filterCountOf(figures.counts, filter, figures.total);

  return {
    filter,
    counts: figures.counts,
    total,
    folderTotal: figures.total,
    rows,
    statusText: filePanelStatusText({
      filter,
      visible: rows.length,
      total,
      query,
    }),
    emptyText: filePanelEmptyText(filter),
    keys: FILE_PANEL_HINTS,
    applyFilter,
    runKey,
  };
}
