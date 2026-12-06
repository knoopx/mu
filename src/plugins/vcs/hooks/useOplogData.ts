import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRepoSource } from "../components/RepoSource";
import { opPatchFiles, type OpPatchFile } from "../lib/opPatch";
import { OPLOG_PANEL_ROWS, OP_PATCH_CACHE } from "../constants";
import { useRepoWatch } from "./useRepoWatch";
import type { OplogRow } from "../types";

export interface OplogSnapshot {
  rows: OplogRow[];
  sel: number;
  fileSel: number;
  files: OpPatchFile[];
}

export interface OplogDataOptions {
  cwd: string;

  enabled: boolean;
}

export interface OplogData {
  rows: OplogRow[];
  sel: number;
  files: OpPatchFile[];
  fileSel: number;

  patch: string;

  error: string | null;

  live(): OplogSnapshot;

  selectOp(index: number): void;
  selectFile(index: number): void;
  setError(message: string | null): void;
  refresh(): Promise<void>;
}

function keepSelection(
  before: OplogSnapshot,
  next: readonly OplogRow[],
): number {
  const keep = before.rows[before.sel]?.op;
  const found =
    keep === undefined ? before.sel : next.findIndex((row) => row.op === keep);
  return Math.min(Math.max(found, 0), Math.max(next.length - 1, 0));
}

export function useOplogData(options: OplogDataOptions): OplogData {
  const { cwd, enabled } = options;

  const [rows, setRows] = useState<OplogRow[]>([]);
  const [sel, setSel] = useState(0);
  const [fileSel, setFileSel] = useState(0);
  const [opPatch, setOpPatch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const files = useMemo(() => opPatchFiles(opPatch), [opPatch]);
  const at = Math.max(0, Math.min(fileSel, files.length - 1));
  const patch = files[at]?.patch ?? "";

  const liveRef = useRef<OplogSnapshot>({
    rows,
    sel,
    fileSel: at,
    files,
  });
  liveRef.current = { rows, sel, fileSel: at, files };

  const seqRef = useRef(0);
  const cacheRef = useRef(new Map<string, string>());

  const source = useRepoSource();

  const readPatch = useCallback(
    async (op: string | undefined): Promise<void> => {
      const seq = ++seqRef.current;
      if (op === undefined) {
        setOpPatch("");
        return;
      }
      const held = cacheRef.current.get(op);
      if (held !== undefined) {
        setOpPatch(held);
        return;
      }
      const out = await source.opPatch(op);
      if (seq !== seqRef.current) return;
      if (out.status === "failed") {
        setError(out.error);
        return;
      }
      if (cacheRef.current.size >= OP_PATCH_CACHE) cacheRef.current.clear();
      cacheRef.current.set(op, out.patch);
      setOpPatch(out.patch);
    },
    [source],
  );

  const refresh = useCallback(async (): Promise<void> => {
    if (!enabled) return;
    const out = await source.oplog(OPLOG_PANEL_ROWS, 0, false);
    if (out.status === "failed") {
      setError(out.error);
      return;
    }
    setError(null);
    const next = keepSelection(liveRef.current, out.rows);
    setRows(out.rows);
    setSel(next);
    await readPatch(out.rows[next]?.op);
  }, [enabled, readPatch, source]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useRepoWatch(cwd, enabled, () => {
    void refresh();
  });

  const selectOp = useCallback(
    (index: number): void => {
      setSel(index);
      void readPatch(liveRef.current.rows[index]?.op);
    },
    [readPatch],
  );

  const selectFile = useCallback((index: number): void => {
    setFileSel(index);
  }, []);

  const live = useCallback((): OplogSnapshot => liveRef.current, []);

  // One object for one panel state, as usePanelStates holds its map by: a fresh
  // one here says the panel moved on every paint of the log.
  return useMemo(
    () => ({
      rows,
      sel,
      files,
      fileSel: at,
      patch,
      error,
      live,
      selectOp,
      selectFile,
      setError,
      refresh,
    }),
    [
      rows,
      sel,
      files,
      at,
      patch,
      error,
      live,
      selectOp,
      selectFile,
      setError,
      refresh,
    ],
  );
}
