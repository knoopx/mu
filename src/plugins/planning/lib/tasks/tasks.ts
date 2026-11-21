import { truncateToWidth } from "../../../../utils/truncate";

export const TASK_STATUSES = ["pending", "in_progress", "completed"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface TaskItem {
  at: number;

  content: string;
  status: TaskStatus;
}

export interface TaskCounts {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
}

export interface TaskBadItem {
  at: number;

  content: string;

  status: string;

  reason: "no content" | "no such status";
}

export type TaskRead = TaskItem | TaskBadItem;

export interface TaskItemShape {
  maxChars: number;

  contentKeys: readonly string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const taskListOf = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null) return [];
  return [value];
};

const STATUS_KEYS = ["status", "state"] as const;

const AT_CONTENT = 0;
const AT_STATUS = 1;

const keyOf = (
  row: Record<string, unknown>,
  keys: readonly string[],
): unknown =>
  keys.reduce<unknown>((found, key) => found ?? row[key], undefined);

const itemText = (value: unknown, maxChars: number): string =>
  truncateToWidth(
    typeof value === "string"
      ? value.replace(/\s+/g, " ").trim()
      : typeof value === "number"
        ? String(value)
        : "",
    maxChars,
  );

const STATUS_WORDS: Readonly<Record<string, TaskStatus>> = {
  pending: "pending",
  todo: "pending",
  upcoming: "pending",
  planned: "pending",
  plannednext: "pending",
  next: "pending",
  open: "pending",
  notstarted: "pending",
  new: "pending",

  inprogress: "in_progress",
  doing: "in_progress",
  started: "in_progress",
  active: "in_progress",
  current: "in_progress",
  ongoing: "in_progress",
  wip: "in_progress",

  completed: "completed",
  complete: "completed",
  done: "completed",
  finished: "completed",
  resolved: "completed",
};

export function taskStatusOf(value: unknown): TaskStatus | null {
  if (value === undefined || value === null) return "pending";
  if (typeof value !== "string") return null;
  const word = value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "");
  if (word === "") return "pending";
  return STATUS_WORDS[word] ?? null;
}

export const taskStatusWordOf = (value: unknown): TaskStatus =>
  taskStatusOf(value) ?? "pending";

interface ReadShape {
  content: string;
  status: TaskStatus | null;

  written: string;
}

function shapeOf(value: unknown, shape: TaskItemShape): ReadShape {
  if (typeof value === "string" || typeof value === "number") {
    return {
      content: itemText(value, shape.maxChars),
      status: "pending",
      written: "",
    };
  }

  if (Array.isArray(value)) {
    const written = value[AT_STATUS];
    return {
      content: itemText(value[AT_CONTENT], shape.maxChars),
      status: taskStatusOf(value[AT_STATUS]),
      written: typeof written === "string" ? written.trim() : "",
    };
  }

  if (isRecord(value)) {
    const written = keyOf(value, STATUS_KEYS);
    return {
      content: itemText(keyOf(value, shape.contentKeys), shape.maxChars),
      status: taskStatusOf(written),
      written: typeof written === "string" ? written.trim() : "",
    };
  }

  return { content: "", status: "pending", written: "" };
}

export function readTaskItem(
  value: unknown,
  at: number,
  shape: TaskItemShape,
): TaskRead {
  const read = shapeOf(value, shape);

  if (read.content === "") {
    return { at, content: "", status: read.written, reason: "no content" };
  }
  if (read.status === null) {
    return {
      at,
      content: read.content,
      status: read.written,
      reason: "no such status",
    };
  }
  return { at: at + 1, content: read.content, status: read.status };
}

export const taskIsBad = (read: TaskRead): read is TaskBadItem =>
  "reason" in read;

export const emptyTaskCounts = (): TaskCounts => ({
  total: 0,
  pending: 0,
  inProgress: 0,
  completed: 0,
});

export function taskCountsOf(items: readonly TaskItem[]): TaskCounts {
  const counts = emptyTaskCounts();
  counts.total = items.length;
  for (const item of items) {
    if (item.status === "pending") counts.pending += 1;
    else if (item.status === "in_progress") counts.inProgress += 1;
    else counts.completed += 1;
  }
  return counts;
}

export function taskRefusalOf(
  bad: readonly TaskBadItem[],
  noun: string,
): string {
  if (bad.some((item) => item.reason === "no content")) {
    return `a ${noun} names nothing to do`;
  }
  return `a ${noun}'s status is not one of pending, in_progress, completed`;
}

export const taskBoundsOf = (
  total: number,
  limit: number,
): {
  shown: number;
  notShown: number;
} => ({
  shown: Math.min(total, limit),
  notShown: Math.max(0, total - limit),
});

export const activeTaskOf = (items: readonly TaskItem[]): TaskItem | null =>
  items.find((item) => item.status === "in_progress") ??
  items.find((item) => item.status === "pending") ??
  null;

export const tasksAreDone = (counts: TaskCounts): boolean =>
  counts.total > 0 && counts.completed === counts.total;
