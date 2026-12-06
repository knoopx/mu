import { useCallback, useMemo } from "react";
import { useAdwaita, type GraphNode, type ToastFn } from "adwaita-gpuix";
import { useGpuixRequired, type PublicInstance } from "@gpuix/react";
import type { EventPayload } from "@gpuix/native";
import {
  isBareKey,
  matchPanelKeyOf,
  runFileKey,
  runStackKey,
} from "../lib/keymap";
import { keyOf, modsOf } from "../../core/lib/ui/keyEvents";
import { type Change, type FileChange } from "adwaita-gpuix";
import type { ComposerTarget } from "../../core/lib/composer/mode";
import { type FilePanelFocus, type RevsetDef } from "../types";
import { BOOKMARK_TARGET } from "../lib/bookmarkPanel";
import { REVSET_TARGET } from "../lib/revsetPanel";
import { useChangeGraph } from "./useChangeGraph";
import type { ChangeImage } from "./useChangeFiles";
import { useChangeStackData } from "./useChangeStackData";
import { useChangeWrites } from "./useChangeWrites";
import { useChangesActions } from "./useChangesActions";
import { usePanelNav, type PanelNavSource } from "./usePanelNav";
import { usePanelListRefs } from "./usePanelListRefs";
import { useChangesSelection } from "./useChangesSelection";

export interface ChangesPanelOptions {
  cwd: string;
  toast: ToastFn;

  enabled: boolean;

  onPickText: (text: string) => void;

  onInstruction(text: string): void;

  descend(target: ComposerTarget): void;
}

export interface ChangesPanelState {
  revsets: readonly RevsetDef[];
  currentRevset: string;

  revsetLabel: string;
  rows: Change[];
  sel: number;
  focus: FilePanelFocus;

  graph: readonly GraphNode[];
  laneCount: number;
  bookmarks: Map<string, string[]>;
  currentId: string | null;

  files: FileChange[];
  fileSel: number;
  patch: string;
  image: ChangeImage | null;

  error: string | null;

  stackListRef: { current: PublicInstance | null };
  fileListRef: { current: PublicInstance | null };
  diffRef: { current: PublicInstance | null };

  selectChange(index: number): void;
  selectFile(index: number): void;
  setFocus(focus: FilePanelFocus): void;

  onKey(event: EventPayload): boolean;

  applyRevset(revset: RevsetDef): void;

  applyBookmark(name: string): Promise<void>;
  forgetBookmark(name: string): Promise<void>;

  refresh(): Promise<void>;
}

export function useChangesPanel(opts: ChangesPanelOptions): ChangesPanelState {
  const { cwd, toast, enabled, onPickText, onInstruction, descend } = opts;
  const renderer = useGpuixRequired();
  const rowHeight = useAdwaita().control.rowHeight;

  const refs = usePanelListRefs(renderer);
  const data = useChangeStackData({ cwd, enabled });
  const selection = useChangesSelection(data.files.length);
  const writes = useChangeWrites({ toast, data });
  const { graph, laneCount } = useChangeGraph(data.rows);
  const nav = usePanelNav({
    source: {
      rowCount: () => data.live().allChanges.length,
      rowSel: () => data.live().sel,
      selectRow: data.selectChange,
      fileCount: () => data.live().files.length,
      fileSel: () => data.live().fileSel,
      selectFile: data.selectFile,
    } satisfies PanelNavSource,
    listRef: refs.stackListRef,
    renderer,
    rowHeight,
  });
  const openBookmark = useCallback(
    (): void => descend(BOOKMARK_TARGET),
    [descend],
  );
  const actions = useChangesActions({
    toast,
    data,
    writes,

    openBookmark,
    onPickText,
    onInstruction,
  });

  const runStackAction = useCallback(
    (id: string): boolean => {
      if (id === "revset") {
        descend(REVSET_TARGET);
        return true;
      }
      return actions.stackAction(id);
    },
    [actions, descend],
  );

  const applyRevset = useCallback(
    (next: RevsetDef): void => {
      data.applyRevset(next);
    },
    [data],
  );

  const applyBookmark = useCallback(
    async (name: string): Promise<void> => {
      const change = writes.selectedChange();
      if (change === undefined || name.trim().length === 0) return;
      const { setBookmarkToChange } = await import("../lib/repo");
      await writes.runMutation(() =>
        setBookmarkToChange(name.trim(), change.change_id),
      );
    },
    [writes],
  );

  const forgetBookmark = useCallback(
    async (name: string): Promise<void> => {
      const { forgetBookmark: forget } = await import("../lib/repo");
      await writes.runMutation(() => forget(name));
    },
    [writes],
  );

  const onKey = useCallback(
    (event: EventPayload): boolean => {
      const key = keyOf(event);
      const mods = modsOf(event);

      const match = matchPanelKeyOf("changes", selection.focus, key, mods);
      const id = match?.id ?? "";

      const actionsOpen = isBareKey(mods) || match?.chord === true;
      if (selection.focus === "stack")
        return runStackKey(id, {
          actionsOpen,
          canFocusFiles: data.live().files.length > 0,
          nav: nav.goList,
          focusFiles: () => selection.setFocus("files"),
          first: nav.firstList,
          last: nav.lastList,
          run: runStackAction,
        });

      return runFileKey(id, {
        actionsOpen,
        nav: nav.goFile,
        focusStack: () => selection.setFocus("stack"),
        scroll: (down) => refs.scrollDiff(down),
        first: nav.firstFile,
        last: nav.lastFile,
        pick: () => actions.filesAction("pick"),
        run: actions.filesAction,
      });
    },
    [actions, data, nav, refs, runStackAction, selection],
  );

  // One object for one panel state, as usePanelStates holds its map by: a fresh
  // one here says the panel moved on every paint of the log, and the composer
  // band is built out of these states.
  return useMemo(
    () => ({
      revsets: data.revsets,
      currentRevset: data.currentRevset,
      revsetLabel: data.revsetLabel,
      rows: data.rows,
      sel: data.sel,
      focus: selection.focus,
      graph,
      laneCount,
      bookmarks: data.bookmarks,
      currentId: data.currentId,
      files: data.files,
      fileSel: data.fileSel,
      patch: data.patch,
      image: data.image,
      error: data.error,
      stackListRef: refs.stackListRef,
      fileListRef: refs.fileListRef,
      diffRef: refs.diffRef,
      selectChange: data.selectChange,
      selectFile: data.selectFile,
      setFocus: selection.setFocus,
      onKey,
      applyRevset,
      applyBookmark,
      forgetBookmark,
      refresh: data.refresh,
    }),
    [
      data,
      selection,
      graph,
      laneCount,
      refs,
      onKey,
      applyRevset,
      applyBookmark,
      forgetBookmark,
    ],
  );
}
