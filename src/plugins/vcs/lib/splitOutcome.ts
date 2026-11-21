import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

import { jjRoot, rebaseAfter, resolveIds } from "./ops";
import {
  failedResult,
  missingResult,
  noRepoResult,
  type VcsBlank,
} from "./answer";
import { blocks, tableOf, toolResult } from "../../core/lib/agent/toolText";
import type {
  RevisionIds,
  SplitOutcome,
  VcsSplitDetails,
  VcsToolStatus,
} from "../types";

export const splitGuard = <D extends VcsSplitDetails>(
  base: VcsBlank<D>,
  rev: string,
  message: string,
  entries: readonly unknown[],
  emptySelection: string,
): AgentToolResult<D> | null => {
  if (rev.length === 0) return missingResult(base, "rev");
  if (message.trim().length === 0) return missingResult(base, "message");
  if (entries.length === 0) return failedResult(base, emptySelection);
  if (jjRoot() === null) return noRepoResult(base);
  return null;
};

const splitFailure = <D extends VcsSplitDetails>(
  text: string,
  base: VcsBlank<D>,
  overrides: Partial<D> = {},
): AgentToolResult<D> =>
  toolResult(text, {
    ...base,
    status: "failed",
    error: text,
    ...overrides,
  } as D);

const halvesOf = (
  selected: RevisionIds,
  remaining: RevisionIds,
): Pick<
  VcsSplitDetails,
  "selected_git" | "selected_change" | "remaining_git" | "remaining_change"
> => ({
  selected_git: selected.git,
  selected_change: selected.change,
  remaining_git: remaining.git,
  remaining_change: remaining.change,
});

export async function reportSplit<D extends VcsSplitDetails>(
  outcome: SplitOutcome,
  base: VcsBlank<D>,
  insertAfter: string,
  statusColumns: Record<string, string | number> = {},
): Promise<AgentToolResult<D>> {
  if (outcome.status === "failed") return splitFailure(outcome.error, base);

  if (outcome.status === "empty-selected")
    return splitFailure(outcome.error, base, {
      status: "empty-selected" as VcsToolStatus,
      ...halvesOf(outcome.selected, outcome.remaining),
    } as Partial<D>);

  const [selected, first] = await Promise.all([
    resolveIds(outcome.selected.change),
    resolveIds(outcome.remaining.change),
  ]);

  if (selected.git.length === 0 || first.git.length === 0) {
    const text = `post-state verification failed: could not re-resolve the selected (${outcome.selected.change}) or remaining (${outcome.remaining.change}) change after the split`;
    return splitFailure(text, base, {
      ...halvesOf(selected, first),
    } as Partial<D>);
  }

  let remaining = first;
  let rebaseFailure = "";
  if (insertAfter.length > 0) {
    rebaseFailure = await rebaseAfter(remaining.change, insertAfter);
    if (rebaseFailure.length === 0)
      remaining = await resolveIds(remaining.change);
  }

  const halves = halvesOf(selected, remaining);

  if (rebaseFailure.length > 0)
    return toolResult(rebaseFailure, {
      ...base,
      ...halves,
      status: "failed" as VcsToolStatus,
      error: rebaseFailure,
    } as D);

  const text = blocks(
    "",
    tableOf([
      { role: "selected", git: selected.git, change: selected.change },
      { role: "remaining", git: remaining.git, change: remaining.change },
    ]),
    insertAfter.length > 0 ? `remaining placed after ${insertAfter}` : "",
  );

  return toolResult(text, {
    ...base,
    ...halves,
    status: "ok" as VcsToolStatus,
    error: "",
  } as D);
}
