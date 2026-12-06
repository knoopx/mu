import { useCallback, useEffect, useMemo, useState } from "react";

import { useCachedResource } from "../../core/hooks/useCachedResource";
import { warmRuntime } from "../../core/lib/languages/runtime";
import { PANEL_ROW_LIMIT, SYMBOL_LANGUAGES } from "../constants";
import { emptyIndex, cachedIndex, buildIndex } from "../lib/index";
import {
  fileStatusText,
  referenceInstructionOf,
  referenceKey,
  referencePanelRows,
  referencePreviewOf,
  referencesEmptyText,
  referencesStatusText,
  symbolInstructionOf,
  symbolPanelRows,
  symbolPreviewOf,
  symbolStatusText,
  symbolsEmptyText,
} from "../lib/panelRows";
import { readReferences, type ReferenceRead } from "../lib/references";
import { levelHints, type SymbolsLevel } from "../lib/shortcuts";
import { searchSymbols } from "../lib/search";
import type {
  ReferenceRow,
  SymbolHit,
  SymbolIndex,
  SymbolsAnchor,
  SymbolsPanelApi,
} from "../types";

export interface SymbolPanelOptions {
  cwd: string;
  query: string;
  open: boolean;

  onInstruction(text: string): void;

  clearQuery(): void;
}

const PANEL_CACHE = new Map<string, SymbolIndex>();

const REFERENCE_CACHE = new Map<string, ReferenceRead>();

const emptyRead: ReferenceRead = {
  declared: null,
  others: [],
  rows: [],
  sites: 0,
  files: 0,
  candidates: 0,
  truncated: false,
};

const readKeyOf = (cwd: string, anchor: SymbolsAnchor): string =>
  `${cwd}\u0000${anchor.path}\u0000${anchor.name}`;

export function useSymbolPanel(options: SymbolPanelOptions): SymbolsPanelApi {
  const { cwd, query, open, onInstruction, clearQuery } = options;

  const resource = useCachedResource<SymbolIndex>({
    cache: PANEL_CACHE,
    key: cwd,
    active: open,
    fallback: cachedIndex(cwd) ?? emptyIndex(cwd),
    load: (report) =>
      buildIndex(cwd, {
        onProgress: (partial) => {
          report(partial);
        },
      }),
  });

  const { reload } = resource;
  useEffect(() => {
    if (!open) return;
    reload();
  }, [open, reload]);

  useEffect(() => {
    if (!open) return;
    void warmRuntime(SYMBOL_LANGUAGES);
  }, [open]);

  const [level, setLevel] = useState<SymbolsLevel>("definitions");
  const [anchor, setAnchor] = useState<SymbolsAnchor | null>(null);

  useEffect(() => {
    if (open) return;
    REFERENCE_CACHE.clear();
    setLevel("definitions");
    setAnchor(null);
  }, [open]);

  const index = resource.data;

  const fileFilter = level === "file" && anchor !== null ? anchor.path : "";
  const found = useMemo(
    () =>
      searchSymbols(
        index,
        { name: query, kind: "", file: fileFilter },
        PANEL_ROW_LIMIT,
      ),
    [index, query, fileFilter],
  );

  const scanned = level === "references" && anchor !== null;
  const references = useCachedResource<ReferenceRead>({
    cache: REFERENCE_CACHE,
    key: anchor === null ? "" : readKeyOf(cwd, anchor),

    active: scanned && !resource.loading,
    fallback:
      REFERENCE_CACHE.get(anchor === null ? "" : readKeyOf(cwd, anchor)) ??
      emptyRead,
    load: () => readReferences(index, anchor?.name ?? "", anchor?.path ?? ""),
  });

  const rows = useMemo(
    () =>
      level === "references"
        ? referencePanelRows(references.data.rows)
        : symbolPanelRows(found.hits),
    [level, references.data.rows, found.hits],
  );

  const referenceOf = useCallback(
    (key: string): ReferenceRow | undefined =>
      references.data.rows.find((row) => referenceKey(row.file) === key),
    [references.data.rows],
  );

  const hitOf = useCallback(
    (key: string): SymbolHit | undefined =>
      found.hits.find((hit) => hit.key === key),
    [found.hits],
  );

  const previewRow = useCallback(
    (key: string) => {
      if (level === "references") {
        const row = referenceOf(key);
        return row === undefined
          ? undefined
          : referencePreviewOf(cwd, anchor?.name ?? "", row);
      }
      const hit = hitOf(key);
      return hit === undefined ? undefined : symbolPreviewOf(cwd, hit);
    },
    [level, referenceOf, hitOf, anchor, cwd],
  );

  const askRow = useCallback(
    (key: string): string => {
      if (level === "references") {
        const row = referenceOf(key);
        if (row === undefined) return "";
        const name = anchor?.name ?? "";
        onInstruction(referenceInstructionOf(name, row));
        return `Asked for ${row.file}:${String(row.first)}`;
      }
      const hit = hitOf(key);
      if (hit === undefined) return "";
      onInstruction(symbolInstructionOf(hit));
      return `Asked for ${hit.symbol.kind} ${hit.symbol.name} in ${hit.path}`;
    },
    [level, referenceOf, hitOf, anchor, onInstruction],
  );

  const back = useCallback((): void => {
    setLevel("definitions");
    setAnchor(null);
    clearQuery();
  }, [clearQuery]);

  const runKey = useCallback(
    (id: string, rowKey: string): boolean => {
      if (id === "") return false;
      if (id === "back") {
        back();
        return true;
      }
      if (id !== "references" && id !== "file") return false;
      const hit = hitOf(rowKey);
      if (hit === undefined) return true;
      setAnchor({
        path: hit.path,
        name: id === "references" ? hit.symbol.name : "",
      });
      setLevel(id === "references" ? "references" : "file");

      clearQuery();
      return true;
    },
    [hitOf, back, clearQuery],
  );

  const definitionsOfFile =
    level === "file" && anchor !== null
      ? (index.byPath.get(anchor.path)?.symbols.length ?? 0)
      : 0;

  const statusText =
    level === "references" && anchor !== null
      ? referencesStatusText(anchor.name, anchor.path, references.data, query)
      : level === "file" && anchor !== null
        ? fileStatusText(
            anchor.path,
            definitionsOfFile,
            found.hits.length,
            query,
          )
        : symbolStatusText(index, found.matched, rows.length, query);

  const emptyText =
    level === "references" && anchor !== null
      ? referencesEmptyText(anchor.name, anchor.path)
      : level === "file" && anchor !== null
        ? query.trim() === ""
          ? "that file holds no definitions"
          : `no definition in that file matches ${JSON.stringify(query)}`
        : query.trim() === "" && index.files.length === 0
          ? symbolsEmptyText("", 0, [])
          : symbolsEmptyText(query, index.files.length, index.languages);

  const keys = useMemo(() => levelHints(level), [level]);

  // One object for one panel state, as usePanelStates holds its map by: it
  // keeps the map it had only while every panel hands over the object it
  // handed over last time. A fresh one here says this panel moved when it did
  // not, and the band under the log is rebuilt on every paint of the log.
  return useMemo(
    () => ({
      index,
      loading: resource.loading,
      error: resource.error,
      level,
      anchor,
      hits: found.hits,
      references: references.data.rows,
      rows,
      total:
        level === "references"
          ? references.data.files
          : level === "file"
            ? definitionsOfFile
            : index.symbols.length,
      statusText,
      emptyText,

      busy: (resource.loading || references.loading) && rows.length === 0,
      busyText:
        level === "references" ? "Reading the files that name it…" : undefined,
      placeholder:
        level === "references" ? "Filter files" : "Filter definitions",
      keys,
      previewRow,
      askRow,
      runKey,
    }),
    [
      index,
      resource,
      references,
      level,
      anchor,
      found.hits,
      rows,
      definitionsOfFile,
      statusText,
      emptyText,
      keys,
      previewRow,
      askRow,
      runKey,
    ],
  );
}
