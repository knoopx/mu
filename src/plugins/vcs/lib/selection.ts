import type { Change } from "adwaita-gpuix";

export interface StackSelection {
  allChanges: readonly Change[];
  sel: number;
}

function rowOf(next: readonly Change[], changeId: string | undefined): number {
  return changeId === undefined
    ? -1
    : next.findIndex((change) => change.change_id === changeId);
}

export function cursorAfterRefresh(
  before: StackSelection,
  next: readonly Change[],
  standOn?: string,
): number {
  const named = rowOf(next, standOn);
  const own = rowOf(next, before.allChanges[before.sel]?.change_id);
  const found = named >= 0 ? named : own >= 0 ? own : before.sel;
  return Math.min(Math.max(found, 0), Math.max(next.length - 1, 0));
}
