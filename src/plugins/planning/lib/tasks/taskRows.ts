import { tableOf } from "../../../core/lib/agent/toolText";
import type {
  ToolPaintRow,
  ToolRowTone,
} from "../../../core/lib/ui/toolRowPaint";
import type { TaskBadItem } from "./tasks";

export function taskFailureLine(
  noun: string,
  bad: readonly TaskBadItem[],
  error: string,
): string {
  const first = bad[0];
  if (first === undefined) return error;

  const where = `${noun} ${String(first.at + 1)}`;
  const what =
    first.reason === "no content"
      ? "names nothing to do"
      : `status “${first.status === "" ? "(nothing)" : first.status}” is none of the three`;

  return `${where} ${what}`;
}

export function taskBadTableOf(
  bad: readonly TaskBadItem[],
  noun: string,
  limit: number,
): string {
  if (bad.length === 0) return "";
  return tableOf(
    bad.slice(0, limit).map((item) => ({
      [noun]: `${noun} ${String(item.at + 1)}`,
      why: item.reason,
      status: item.status === "" ? "(nothing)" : item.status,
      content: item.content === "" ? "(nothing)" : item.content,
    })),
  );
}

export function taskBadRowsOf(
  bad: readonly TaskBadItem[],
  limit: number,
): ToolPaintRow[] {
  return bad.slice(0, limit).map((item) => ({
    key: String(item.at + 1),
    id: String(item.at + 1),
    primary: item.content === "" ? "(nothing to do)" : item.content,
    secondary:
      item.reason === "no content"
        ? ""
        : `status: ${item.status === "" ? "(nothing)" : item.status}`,
    badge: item.reason,
    tone: "bad" as ToolRowTone,
  }));
}
