import { useCallback, useMemo, useState } from "react";
import type { EventPayload } from "@gpuix/native";
import { ALL_FILES, filterCountOf, type FileFilterCount } from "../lib/files/filters";
import { fileRowsFrom, folderFiguresOf } from "../lib/files/fileList";
import { filePanelEmptyText, filePanelStatusText } from "../lib/files/panelStatus";
import { filePanelTakesKey, FILE_PANEL_HINTS } from "../lib/files/shortcuts";
import { keyOf, modsOf } from "../lib/ui/keyEvents";
import type { ComposerTarget } from "../lib/composer/mode";
import type { ComposerPanelRow } from "../components/composer/Composer";
import { FILE_FILTER_TARGET } from "../lib/files/filterPanel";
import type { FileListState } from "./useFileList";

/** What the band says while the folder under the caret is still being read. */
export const FILE_BUSY_TEXT = "Reading the folder…";

export interface FilePanelOptions {
  open: boolean;
  query: string;
  /** The folder's files, already read off the window's thread by `useFileList`. */
  files: FileListState;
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
  /** The listing is still being read: the band says so instead of naming nothing. */
  busy: boolean;
  error: string | null;
  applyFilter(id: string): void;
  runKey(event: EventPayload): boolean;
}
const NO_FIGURES = { total: 0, counts: [] as readonly FileFilterCount[] };
export function useFilePanel(options: FilePanelOptions): FilePanelApi {
  const { open, query, files, descend } = options;
  const [filter, setFilter] = useState(ALL_FILES);
  // The figures are a walk over the listing, so they are taken once per listing
  // and never once per paint: a streamed answer repaints the window many times
  // a second and the folder under it does not move.
  const figures = useMemo(
    () => (open ? folderFiguresOf(files.paths) : NO_FIGURES),
    [open, files.paths],
  );
  const rows = useMemo(
    () => (open ? fileRowsFrom(files.paths, filter, query) : []),
    [open, files.paths, filter, query],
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
  // One object for one panel state, as usePanelStates holds its map by. See
  // useShellPanel: a fresh one here rebuilds the band on every paint.
  return useMemo(
    () => ({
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
      busy: open && files.loading,
      error: files.error,
      applyFilter,
      runKey,
    }),
    [
      filter,
      figures,
      total,
      rows,
      query,
      open,
      files.loading,
      files.error,
      applyFilter,
      runKey,
    ],
  );
}