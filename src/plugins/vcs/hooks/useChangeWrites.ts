import { useCallback, useMemo, useRef } from "react";
import type { ToastFn } from "adwaita-gpuix";
import { type Change } from "adwaita-gpuix";
import type { WriteOutcome } from "../lib/repo";
import { useRepoWrites } from "./useRepoWrites";
import type { StackData } from "./useChangeStackData";

export interface ChangeWritesOptions {
  toast: ToastFn;

  data: StackData;
}

export interface ChangeWrites {
  selectedChange(): Change | undefined;

  runMutation(write: () => Promise<WriteOutcome>): Promise<void>;

  sentToAgent(what: string): void;
}

export function useChangeWrites(options: ChangeWritesOptions): ChangeWrites {
  const latest = useRef(options);
  latest.current = options;

  const writes = useRepoWrites({
    toast: options.toast,
    refresh: (standOn?: string) => latest.current.data.refresh(standOn),
    setError: (message: string | null): void =>
      latest.current.data.setError(message),
  });

  const selectedChange = useCallback((): Change | undefined => {
    const live = latest.current.data.live();
    return live.allChanges[live.sel];
  }, []);

  // One object for one panel state, as usePanelStates holds its map by: a fresh
  // one here says the panel moved on every paint of the log.
  return useMemo(
    () => ({
      selectedChange,
      runMutation: writes.runMutation,
      sentToAgent: writes.sentToAgent,
    }),
    [selectedChange, writes],
  );
}
