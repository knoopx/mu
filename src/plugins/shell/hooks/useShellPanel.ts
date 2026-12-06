import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { PanelContext } from "../../core/lib/plugin/manifest";
import type { ShellHistory } from "../lib/history";
import { dropNoticeOf } from "../lib/rows";
import type { ShellPanelState } from "../types";

/**
 * The shell band: the lines this folder has run, and the way to run one more.
 *
 * Running a line hands it to the session, which answers into the conversation
 * log; the store keeps only the line, so it can be run again.
 */
export function useShellPanel(
  store: ShellHistory,
  ctx: PanelContext,
): ShellPanelState {
  useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  const { cwd, actions } = ctx;

  const run = useCallback(
    (command: string): void => {
      const line = command.trim();
      if (line === "") return;
      store.record(cwd, line);
      actions.clearQuery();
      actions.runCommand(line);
    },
    [store, cwd, actions],
  );

  const drop = useCallback(
    (command: string): string =>
      dropNoticeOf({ command, gone: store.drop(cwd, command) }),
    [store, cwd],
  );

  // One object for one panel state, the way usePanelStates holds its map: it
  // keeps the map it had only while every panel hands over the object it
  // handed over last time. A fresh one here says this panel moved when it did
  // not, and the band under the log is rebuilt on every paint of the log.
  const runs = store.of(cwd);

  return useMemo(() => ({ runs, run, drop }), [runs, run, drop]);
}
