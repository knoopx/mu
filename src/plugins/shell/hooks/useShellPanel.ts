import { useSyncExternalStore } from "react";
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

  const run = (command: string): void => {
    const line = command.trim();
    if (line === "") return;
    store.record(ctx.cwd, line);
    ctx.actions.clearQuery();
    ctx.actions.runCommand(line);
  };

  const drop = (command: string): string =>
    dropNoticeOf({ command, gone: store.drop(ctx.cwd, command) });

  return { runs: store.of(ctx.cwd), run, drop };
}
