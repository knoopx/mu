import { useCallback, useMemo, useRef } from "react";
import type { ToastFn } from "adwaita-gpuix";
import { failMessage, type WriteOutcome } from "../lib/repo";

export interface RepoWritesOptions {
  toast: ToastFn;

  refresh(standOn?: string): Promise<void>;

  setError(message: string | null): void;
}

export interface RepoWrites {
  runMutation(write: () => Promise<WriteOutcome>): Promise<void>;

  sentToAgent(what: string): void;
}

export function useRepoWrites(options: RepoWritesOptions): RepoWrites {
  const latest = useRef(options);
  latest.current = options;

  const runMutation = useCallback(
    async (write: () => Promise<WriteOutcome>): Promise<void> => {
      const { toast, refresh, setError } = latest.current;
      try {
        const { message, cursor } = await write();
        toast(message, { type: "success" });
        setError(null);
        await refresh(cursor);
      } catch (e) {
        const failure = failMessage(e);
        setError(failure);
        toast(failure, { type: "error" });
      }
    },
    [],
  );

  const sentToAgent = useCallback((what: string): void => {
    latest.current.toast(`${what} — sent to the agent`, { type: "info" });
  }, []);

  // One object for one panel state, as usePanelStates holds its map by: a fresh
  // one here says the panel moved on every paint of the log.
  return useMemo(
    () => ({ runMutation, sentToAgent }),
    [runMutation, sentToAgent],
  );
}
