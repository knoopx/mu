import {
  detailList,
  detailNumber,
  detailRows,
  detailText,
  detailsAs,
} from "../../../core/lib/agent/toolDetails";
import {
  taskCountsOf,
  taskStatusWordOf,
  type TaskBadItem,
  type TaskCounts,
  type TaskItem,
} from "./tasks";

export function taskItemOfDetails(value: unknown): TaskItem | null {
  const written = detailsAs<TaskItem>(value);
  if (written === null) return null;

  const content = detailText(written.content).trim();
  if (content === "") return null;

  return {
    at: detailNumber(written.at),
    content,
    status: taskStatusWordOf(written.status),
  };
}

export function taskBadOfDetails(value: unknown): TaskBadItem {
  const written = detailsAs<TaskBadItem>(value) ?? {
    at: 0,
    content: "",
    status: "",
    reason: "no content" as const,
  };

  return {
    at: detailNumber(written.at),
    content: detailText(written.content),
    status: detailText(written.status),
    reason:
      detailText(written.reason) === "no such status"
        ? "no such status"
        : "no content",
  };
}

export const taskItemsOfDetails = (value: unknown): TaskItem[] =>
  detailRows(value, taskItemOfDetails);

export const taskBadsOfDetails = (value: unknown): TaskBadItem[] =>
  detailList<unknown>(value).map(taskBadOfDetails);

export function taskCountsOfDetails(
  value: unknown,
  items: readonly TaskItem[],
): TaskCounts {
  const written = detailsAs<TaskCounts>(value);
  if (written === null) return taskCountsOf(items);

  return {
    total: detailNumber(written.total),
    pending: detailNumber(written.pending),
    inProgress: detailNumber(written.inProgress),
    completed: detailNumber(written.completed),
  };
}
