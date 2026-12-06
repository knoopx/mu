import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { failMessage } from "../lib/repo";
import { cursorAfterRefresh } from "../lib/selection";
import { useRepoSource } from "../components/RepoSource";
import { DEFAULT_REVSET, REVSETS } from "../constants";
import { bookmarksByChange, type Change, type FileChange } from "adwaita-gpuix";
import { type RevsetDef } from "../types";
import { type ChangeImage, useChangeFiles } from "./useChangeFiles";
import { useRepoWatch } from "./useRepoWatch";

export interface StackSnapshot {
  allChanges: Change[];
  sel: number;
  fileSel: number;
  files: FileChange[];
}

export interface StackDataOptions {
  cwd: string;

  enabled: boolean;
}

export interface StackData {
  revsets: readonly RevsetDef[];

  currentRevset: string;

  revsetLabel: string;
  rows: Change[];
  sel: number;
  files: FileChange[];
  fileSel: number;
  patch: string;
  image: ChangeImage | null;
  error: string | null;
  bookmarks: Map<string, string[]>;
  currentId: string | null;

  live(): StackSnapshot;

  selectChange(index: number): void;
  selectFile(index: number): void;
  setError(message: string | null): void;

  applyRevset(revset: RevsetDef): void;

  refresh(standOn?: string): Promise<void>;
}

export function useChangeStackData(options: StackDataOptions): StackData {
  const { cwd, enabled } = options;

  const [revset, setRevset] = useState<RevsetDef>(DEFAULT_REVSET);
  const [allChanges, setAllChanges] = useState<Change[]>([]);
  const [sel, setSel] = useState(0);
  const [bookmarks, setBookmarks] = useState<Map<string, string[]>>(new Map());
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    files,
    fileSel,
    patch,
    image,
    show: showFiles,
    select: selectFileOf,
    setFileSel,
  } = useChangeFiles();

  const source = useRepoSource();

  const liveRef = useRef<StackSnapshot>({ allChanges, sel, fileSel, files });
  liveRef.current = { allChanges, sel, fileSel, files };

  const resetSelectionRef = useRef(false);

  const refresh = useCallback(
    async (standOn?: string): Promise<void> => {
      if (!enabled) return;
      try {
        const [chs, bms, cur] = await Promise.all([
          source.changes(revset.revset),
          source.bookmarks(),
          source.currentChangeId(),
        ]);
        setAllChanges(chs);
        setBookmarks(bookmarksByChange(bms));
        setCurrentId(cur);
        setError(null);
        if (resetSelectionRef.current) {
          resetSelectionRef.current = false;
          setSel(0);
          setFileSel(0);
          await showFiles(chs[0], 0);
          return;
        }
        const next = cursorAfterRefresh(liveRef.current, chs, standOn);
        setSel(next);
        await showFiles(chs[next]);
      } catch (e) {
        setError(failMessage(e));
      }
    },
    [enabled, revset.revset, showFiles, setFileSel, source],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useRepoWatch(cwd, enabled, () => {
    void refresh();
  });

  const selectChange = useCallback(
    (index: number): void => {
      setSel(index);
      void showFiles(liveRef.current.allChanges[index]);
    },
    [showFiles],
  );

  const selectFile = useCallback(
    (index: number): void => {
      const live = liveRef.current;
      selectFileOf(live.allChanges[live.sel], index);
    },
    [selectFileOf],
  );

  const applyRevset = useCallback((next: RevsetDef): void => {
    if (next.revset.length === 0) return;
    resetSelectionRef.current = true;
    setRevset(next);
  }, []);

  const live = useCallback((): StackSnapshot => liveRef.current, []);

  // One object for one panel state, as usePanelStates holds its map by: a fresh
  // one here says the panel moved on every paint of the log, and the composer
  // band is built out of these states.
  return useMemo(
    () => ({
      revsets: REVSETS,
      currentRevset: revset.revset,
      revsetLabel: revset.label,
      rows: allChanges,
      sel,
      files,
      fileSel,
      patch,
      image,
      error,
      bookmarks,
      currentId,
      live,
      selectChange,
      selectFile,
      setError,
      applyRevset,
      refresh,
    }),
    [
      revset.revset,
      revset.label,
      allChanges,
      sel,
      files,
      fileSel,
      patch,
      image,
      error,
      bookmarks,
      currentId,
      live,
      selectChange,
      selectFile,
      setError,
      applyRevset,
      refresh,
    ],
  );
}
