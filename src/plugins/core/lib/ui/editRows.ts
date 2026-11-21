import { rowLineOf } from "../agent/toolText";
import type { EditOutcome } from "../utils/edits";
import type { ToolPaintRow } from "./toolRowPaint";

export function editRowsOf(changes: readonly EditOutcome[]): ToolPaintRow[] {
  return changes.map((change, index) => ({
    key: `change-${String(index)}`,
    id: String(index + 1),
    primary: rowLineOf(change.find),
    secondary: change.applied
      ? rowLineOf(change.replace)
      : rowLineOf(change.reason),
    badge: change.applied ? "applied" : "refused",
    tone: change.applied ? undefined : "warn",
    trailing:
      change.applied || change.count < 2
        ? ""
        : `${String(change.count)} places`,
  }));
}
