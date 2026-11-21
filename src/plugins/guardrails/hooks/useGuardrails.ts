import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import type { ProgramPaneProps } from "../components/ProgramPane";
import {
  clearDecision,
  decisionEmptyOf,
  decisionOf,
  decisionRowsOf,
  decisionStatusOf,
  flipDecision,
} from "../lib/panelRows";
import { guardrailsStore, type GuardrailsSnapshot } from "../lib/store";

export interface GuardrailsPanelOptions {
  query: string;
  open: boolean;
  windowWidth: number | undefined;
  clearQuery(): void;
}

export interface GuardrailsPanelState {
  snapshot: GuardrailsSnapshot;
  error: string;
  rows: ComposerPanelRow[];
  total: number;
  statusText: string;
  emptyText: string;
  band: number | undefined;
  placeholder: string;
  paneOf(key: string): ProgramPaneProps;
  flip(key: string): string;
  remove(key: string): string;
  reload(): string;
}

/** The panel over the one table: every program decision, filtered by words. */
export function useGuardrailsPanel(
  options: GuardrailsPanelOptions,
): GuardrailsPanelState {
  const { query, open, windowWidth } = options;
  const snapshot = useSyncExternalStore(
    guardrailsStore.subscribe,
    guardrailsStore.getSnapshot,
    guardrailsStore.getSnapshot,
  );

  useEffect(() => {
    if (open) guardrailsStore.refresh();
  }, [open]);

  const rows = useMemo(
    () => decisionRowsOf(snapshot.entries, query),
    [snapshot, query],
  );
  const statusText = useMemo(
    () => decisionStatusOf(snapshot.entries, rows.length),
    [snapshot, rows.length],
  );
  const emptyText = decisionEmptyOf(snapshot.entries, query);
  const flip = useCallback((key: string): string => flipDecision(key), []);
  const remove = useCallback((key: string): string => clearDecision(key), []);
  const reload = useCallback((): string => guardrailsStore.refresh(), []);

  return {
    snapshot,
    error: snapshot.error,
    rows,
    total: snapshot.entries.length,
    statusText,
    emptyText,
    band: windowWidth,
    placeholder: "Filter the programs you decided about",
    paneOf: (key: string): ProgramPaneProps => ({
      entry: decisionOf(snapshot.entries, key) ?? null,
      emptyText,
    }),
    flip,
    remove,
    reload,
  };
}
