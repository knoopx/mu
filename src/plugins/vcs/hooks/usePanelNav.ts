import { useCallback, useMemo, useRef } from "react";
import type { PublicInstance } from "@gpuix/react";
import type { NativeRenderer } from "@gpuix/native/host";
import { lastIndex, navIndex, shownRows } from "../lib/nav";
import type { NavDirection } from "../types";

export interface PanelNavSource {
  rowCount(): number;
  rowSel(): number;
  selectRow(index: number): void;

  fileCount(): number;
  fileSel(): number;
  selectFile(index: number): void;
}

export interface PanelNavOptions {
  source: PanelNavSource;

  listRef: { current: PublicInstance | null };
  renderer: NativeRenderer;
  rowHeight: number;
}

export interface PanelNav {
  goList(direction: NavDirection): void;
  goFile(direction: NavDirection): void;

  firstList(): void;
  lastList(): void;
  firstFile(): void;
  lastFile(): void;
}

const FALLBACK_ROWS = 10;

export function usePanelNav(options: PanelNavOptions): PanelNav {
  const { listRef, renderer, rowHeight } = options;
  // The caller builds its source out of live figures, so it is a fresh object on
  // every paint. Held on a reference and read when the key answers, it wakes no
  // callback: a callback woken per paint wakes the panel holding it, and a panel
  // woken per paint hands usePanelStates a state that moved when it stood still.
  const live = useRef(options.source);
  live.current = options.source;

  const pageRows = useCallback((): number => {
    const id = listRef.current?.id;
    if (id === undefined) return FALLBACK_ROWS;
    const viewH = renderer.getListScrollTop?.(id)?.[2] ?? 0;
    if (viewH <= 0) return FALLBACK_ROWS;
    const count = Math.floor(viewH / rowHeight);
    return count > 1 ? count - 1 : FALLBACK_ROWS;
  }, [listRef, renderer, rowHeight]);

  const goList = useCallback(
    (direction: NavDirection): void => {
      const source = live.current;
      const total = shownRows(source.rowCount());
      if (total === 0) return;
      const from = source.rowSel();
      const next = navIndex(from, total, direction, pageRows());
      if (next === from) return;
      source.selectRow(next);
    },
    [pageRows],
  );

  const goFile = useCallback(
    (direction: NavDirection): void => {
      const source = live.current;
      const total = shownRows(source.fileCount());
      if (total === 0) return;
      const from = source.fileSel();
      const next = navIndex(from, total, direction, FALLBACK_ROWS);
      if (next === from) return;
      source.selectFile(next);
    },
    [],
  );

  const jumpList = useCallback(
    (index: number): void => {
      const source = live.current;
      if (shownRows(source.rowCount()) === 0) return;
      source.selectRow(index);
    },
    [],
  );

  const jumpFile = useCallback(
    (index: number): void => {
      const source = live.current;
      if (shownRows(source.fileCount()) === 0) return;
      source.selectFile(index);
    },
    [],
  );

  // The count is read when the key answers, so a refresh that came in between
  // renders cannot leave the cursor standing past the last row.
  return useMemo(
    () => ({
      goList,
      goFile,
      firstList: () => jumpList(0),
      lastList: () => jumpList(lastIndex(live.current.rowCount())),
      firstFile: () => jumpFile(0),
      lastFile: () => jumpFile(lastIndex(live.current.fileCount())),
    }),
    [goList, goFile, jumpList, jumpFile],
  );
}
