import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdwaita, type ToastFn } from "adwaita-gpuix";
import { useGpuixRequired, type PublicInstance } from "@gpuix/react";
import type { EventPayload } from "@gpuix/native";
import { keyOf, modsOf } from "../../core/lib/ui/keyEvents";
import {
  isBareKey,
  matchPanelKey,
  runFileKey,
  runOplogKey,
} from "../lib/keymap";
import { redoOperation, restoreOperation, undoOperation } from "../lib/repo";
import { openPanelFile } from "../lib/fileOpen";
import { useOplogData } from "./useOplogData";
import { useRepoWrites } from "./useRepoWrites";
import { usePanelListRefs } from "./usePanelListRefs";
import { usePanelNav, type PanelNavSource } from "./usePanelNav";
import type { OpPatchFile } from "../lib/opPatch";
import type { FilePanelFocus, OplogRow } from "../types";

export interface OplogPanelOptions {
  cwd: string;
  toast: ToastFn;

  enabled: boolean;
}

export interface OplogPanelState {
  rows: readonly OplogRow[];
  sel: number;
  focus: FilePanelFocus;

  files: readonly OpPatchFile[];
  fileSel: number;
  patch: string;

  error: string | null;

  stackListRef: { current: PublicInstance | null };
  fileListRef: { current: PublicInstance | null };
  diffRef: { current: PublicInstance | null };

  selectOp(index: number): void;
  selectFile(index: number): void;
  setFocus(focus: FilePanelFocus): void;

  onKey(event: EventPayload): boolean;
}

export function useOplogPanel(options: OplogPanelOptions): OplogPanelState {
  const { cwd, toast, enabled } = options;
  const renderer = useGpuixRequired();
  const rowHeight = useAdwaita().control.rowHeight;

  const refs = usePanelListRefs(renderer);
  const data = useOplogData({ cwd, enabled });
  const [focus, setFocus] = useState<FilePanelFocus>("stack");

  const nav = usePanelNav({
    source: {
      rowCount: () => data.live().rows.length,
      rowSel: () => data.live().sel,
      selectRow: data.selectOp,
      fileCount: () => data.live().files.length,
      fileSel: () => data.live().fileSel,
      selectFile: data.selectFile,
    } satisfies PanelNavSource,
    listRef: refs.stackListRef,
    renderer,
    rowHeight,
  });

  useEffect(() => {
    if (data.files.length === 0) setFocus("stack");
  }, [data.files.length]);

  const { runMutation } = useRepoWrites({
    toast,
    refresh: data.refresh,
    setError: data.setError,
  });

  const oplogAction = useCallback(
    (id: string): boolean => {
      if (id === "undo") {
        void runMutation(undoOperation);
        return true;
      }
      if (id === "redo") {
        void runMutation(redoOperation);
        return true;
      }
      if (id !== "restore") return false;

      const live = data.live();
      const op = live.rows[live.sel]?.op;
      if (op === undefined) return false;
      if (live.sel === 0) {
        toast("Already at the current operation", { type: "info" });
        return true;
      }
      void runMutation(() => restoreOperation(op));
      return true;
    },
    [data, runMutation, toast],
  );

  const oplogFileAction = useCallback(
    (id: string): boolean => {
      if (id !== "open" && id !== "edit") return false;
      const live = data.live();
      const file = live.files[live.fileSel];
      if (file === undefined) return false;
      openPanelFile(file.path, id === "open" ? "default app" : "editor", toast);
      return true;
    },
    [data, toast],
  );

  const onKey = useCallback(
    (event: EventPayload): boolean => {
      const key = keyOf(event);
      const mods = modsOf(event);

      const actionsOpen = isBareKey(mods);
      const id = matchPanelKey("oplog", focus, key, mods);
      if (focus === "stack")
        return runOplogKey(id, {
          actionsOpen,
          canFocusFiles: data.live().files.length > 0,
          nav: nav.goList,
          focusFiles: () => setFocus("files"),
          first: nav.firstList,
          last: nav.lastList,
          run: oplogAction,
        });

      return runFileKey(id, {
        actionsOpen,
        nav: nav.goFile,
        focusStack: () => setFocus("stack"),
        scroll: (down) => refs.scrollDiff(down),
        first: nav.firstFile,
        last: nav.lastFile,
        pick: () => false,
        run: oplogFileAction,
      });
    },
    [data, focus, nav, oplogAction, oplogFileAction, refs],
  );

  // One object for one panel state, as usePanelStates holds its map by: a fresh
  // one here says the panel moved on every paint of the log, and the composer
  // band is built out of these states.
  return useMemo(
    () => ({
      rows: data.rows,
      sel: data.sel,
      focus,
      files: data.files,
      fileSel: data.fileSel,
      patch: data.patch,
      error: data.error,
      stackListRef: refs.stackListRef,
      fileListRef: refs.fileListRef,
      diffRef: refs.diffRef,
      selectOp: data.selectOp,
      selectFile: data.selectFile,
      setFocus,
      onKey,
    }),
    [data, focus, refs, setFocus, onKey],
  );
}
