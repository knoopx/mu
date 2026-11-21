import { kindOf } from "./kinds";
import type {
  Concept,
  MemoryAttribute,
  MemoryLink,
  MemoryRevision,
  MemoryScope,
  MemorySnapshot,
  MemoryVersion,
} from "../types";
import type { SqlRow } from "../../core/lib/utils/sql";

const ACTIONS: readonly MemoryVersion["action"][] = [
  "create",
  "update",
  "forget",
];

const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

const num = (value: unknown, fallback = 0): number => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const flag = (value: unknown): boolean => num(value) === 1;

const jsonRows = (value: unknown): SqlRow[] => {
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SqlRow =>
        typeof entry === "object" && entry !== null && !Array.isArray(entry),
    );
  } catch {
    return [];
  }
};

const words = (value: unknown): string[] => {
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((word): word is string => typeof word === "string")
      : [];
  } catch {
    return [];
  }
};

const objectList = (value: unknown): SqlRow[] =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is SqlRow =>
          typeof entry === "object" && entry !== null && !Array.isArray(entry),
      )
    : [];

const wordList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((word): word is string => typeof word === "string")
    : [];

const attributesFrom = (rows: readonly SqlRow[]): MemoryAttribute[] =>
  rows
    .map((entry) => ({
      label: text(entry.label).trim(),
      value: text(entry.value).trim(),
    }))
    .filter((entry) => entry.label !== "" && entry.value !== "");

const linksFrom = (rows: readonly SqlRow[]): MemoryLink[] =>
  rows
    .map((entry) => ({
      to: text(entry.to).trim(),
      rel: text(entry.rel).trim(),
    }))
    .filter((entry) => entry.to !== "");

const attributesOf = (value: unknown): MemoryAttribute[] =>
  attributesFrom(jsonRows(value));

const linksOf = (value: unknown): MemoryLink[] => linksFrom(jsonRows(value));

export function conceptOfRow(row: SqlRow): Concept | null {
  const name = text(row.name).trim();
  const summary = text(row.summary).trim();
  if (name === "" || summary === "") return null;

  const scope: MemoryScope = row.scope === "project" ? "project" : "global";

  return {
    name,
    kind: kindOf(row.kind),
    scope,
    projectId:
      scope === "project" && typeof row.project_id === "string"
        ? row.project_id
        : null,
    summary,
    details: text(row.details),
    tags: words(row.tags_json),
    attributes: attributesOf(row.attributes_json),
    links: linksOf(row.links_json),
    importance: Math.max(0, Math.min(100, num(row.importance, 50))),
    version: Math.max(1, num(row.version, 1)),
    createdAt: num(row.created_at),
    updatedAt: num(row.updated_at),
    accessedAt: num(row.last_accessed_at),
    accessCount: num(row.access_count),
    sessionId: text(row.session_id),
    writeReason: text(row.write_reason),
  };
}

export function versionOfRow(row: SqlRow): MemoryVersion | null {
  const version = num(row.version);
  if (version <= 0) return null;
  const action = text(row.action) as MemoryVersion["action"];
  if (!(ACTIONS as readonly string[]).includes(action)) return null;

  let summary = "";
  try {
    const snapshot: unknown = JSON.parse(text(row.snapshot_json, "{}"));
    if (typeof snapshot === "object" && snapshot !== null)
      summary = text((snapshot as SqlRow).summary);
  } catch {
    summary = "";
  }

  return {
    version,
    action,
    at: num(row.created_at),
    reason: text(row.write_reason),
    sessionId: text(row.session_id),
    summary,
  };
}

export function snapshotOfRow(row: SqlRow): MemorySnapshot | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text(row.snapshot_json, "{}"));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
    return null;

  const snap = parsed as SqlRow;
  const name = text(snap.name).trim();
  if (name === "") return null;

  const scope: MemoryScope = snap.scope === "project" ? "project" : "global";
  return {
    name,
    kind: kindOf(snap.kind),
    scope,
    projectId:
      scope === "project" && typeof snap.projectId === "string"
        ? snap.projectId
        : null,
    summary: text(snap.summary),
    details: text(snap.details),
    tags: wordList(snap.tags),
    attributes: attributesFrom(objectList(snap.attributes)),
    links: linksFrom(objectList(snap.links)),
    importance: Math.max(0, Math.min(100, num(snap.importance, 50))),
    version: Math.max(1, num(snap.version, 1)),
    createdAt: num(snap.createdAt),
    updatedAt: num(snap.updatedAt),
    sessionId: text(snap.sessionId),
    writeReason: text(snap.writeReason),
  };
}

export function revisionOfRow(row: SqlRow): MemoryRevision | null {
  const version = versionOfRow(row);
  if (version === null) return null;
  return { ...version, snapshot: snapshotOfRow(row) };
}

export const snapshotOf = (concept: Concept): string =>
  JSON.stringify({
    scope: concept.scope,
    projectId: concept.projectId,
    name: concept.name,
    summary: concept.summary,
    details: concept.details,
    kind: concept.kind,
    tags: concept.tags,
    attributes: concept.attributes,
    links: concept.links,
    importance: concept.importance,
    sessionId: concept.sessionId,
    writeReason: concept.writeReason,
    version: concept.version,
    createdAt: concept.createdAt,
    updatedAt: concept.updatedAt,
  });
