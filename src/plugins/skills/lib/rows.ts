import type { SqlRow } from "../../core/lib/utils/sql";
import type { SkillHit, SkillRevision, SkillRow } from "../types";

const text = (value: unknown): string =>
  typeof value === "string"
    ? value
    : typeof value === "number"
      ? String(value)
      : "";

const whole = (value: unknown, floor = 0): number => {
  const as =
    typeof value === "bigint"
      ? Number(value)
      : typeof value === "number"
        ? value
        : floor;
  return Number.isFinite(as) ? Math.max(floor, Math.trunc(as)) : floor;
};

function relatedFrom(value: unknown): string[] {
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(
        parsed
          .filter((given): given is string => typeof given === "string")
          .map((given) => given.trim())
          .filter((given) => given !== ""),
      ),
    ];
  } catch {
    return [];
  }
}

export function skillOfRow(row: SqlRow): SkillRow {
  return {
    name: text(row["name"]),
    description: text(row["description"]),
    body: text(row["body"]),
    origin: "written",
    plugin: "",
    reason: text(row["reason"]),
    sessionId: text(row["session_id"]),
    version: whole(row["version"], 1),
    createdAt: whole(row["created_at"]),
    updatedAt: whole(row["updated_at"]),
    accessedAt: whole(row["accessed_at"]),
    accessCount: whole(row["access_count"]),
    related: relatedFrom(row["related"]),
  };
}

function snapshotOf(value: unknown): {
  description: string;
  body: string;
  reason: string;
} {
  const none = { description: "", body: "", reason: "" };
  if (typeof value !== "string" || value.trim() === "") return none;
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return none;
    const page = parsed as Record<string, unknown>;
    return {
      description: text(page["description"]),
      body: text(page["body"]),
      reason: text(page["reason"]),
    };
  } catch {
    return none;
  }
}

export function revisionOfRow(row: SqlRow): SkillRevision {
  const action = text(row["action"]);
  const snapshot = snapshotOf(row["snapshot_json"]);
  return {
    name: text(row["name"]),
    version: whole(row["version"], 1),
    action:
      action === "write" || action === "replace" || action === "forget"
        ? action
        : "replace",
    writeReason: text(row["write_reason"]),
    sessionId: text(row["session_id"]),
    createdAt: whole(row["created_at"]),
    description: snapshot.description,
    body: snapshot.body,
  };
}

export function hitOfRow(row: SqlRow): SkillHit {
  return {
    row: skillOfRow(row),
    snippet: text(row["snippet"]).replace(/\s+/g, " ").trim(),
  };
}
