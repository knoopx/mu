import {
  detailFlag,
  detailList,
  detailNumber,
  detailText,
  detailWord,
  figureOf,
} from "../../core/lib/agent/toolDetails";
import {
  chip,
  chipWhen,
  type ToolPaintRow,
  type ToolRowCell,
} from "../../core/lib/ui/toolRowPaint";
import { ownsCommand } from "../../core/lib/agent/toolNames";
import { kindLabel, MEMORY_KINDS, slugOf, titleOf } from "./kinds";
import { ANSWER_ROWS, HISTORY_ROWS, MEMORY_COMMAND_NAMES } from "../constants";
import { relativeAge } from "../../core/lib/utils/time";
import { isBuiltinPage } from "./builtin";
import type {
  Concept,
  MemoryEdge,
  MemoryFigure,
  MemoryKind,
  MemoryVersion,
  ReadScope,
} from "../types";

const STATUSES: readonly MemoryFigure["status"][] = [
  "ok",
  "empty",
  "not-found",
  "no-results",
  "conflict",
  "rejected",
  "failed",
];

const KINDS: readonly MemoryFigure["kind"][] = [
  "catalog",
  "search",
  "get",
  "add",
  "update",
  "forget",
  "history",
  "graph",
];

const VERSION_ACTIONS: readonly MemoryVersion["action"][] = [
  "create",
  "update",
  "forget",
];

const SCOPES: readonly ReadScope[] = ["all", "global", "project"];

export const isMemoryCommand = (name: string): boolean =>
  ownsCommand(MEMORY_COMMAND_NAMES, name);

function conceptOf(value: unknown): Concept | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const name = detailText(row.name).trim();
  if (name === "") return null;
  const kind = detailWord(row.kind, MEMORY_KINDS, "fact") as MemoryKind;

  return {
    name,
    kind,
    scope: detailWord(
      row.scope,
      ["global", "project"],
      "global",
    ) as Concept["scope"],
    projectId:
      detailWord(row.scope, ["global", "project"], "global") === "project"
        ? detailText(row.projectId)
        : null,
    summary: detailText(row.summary),
    details: detailText(row.details),
    tags: detailList<string>(row.tags).filter((tag) => tag !== ""),
    attributes: [],
    links: [],
    importance: detailNumber(row.importance),
    version: detailNumber(row.version),
    createdAt: detailNumber(row.createdAt),
    updatedAt: detailNumber(row.updatedAt),
    accessedAt: 0,
    accessCount: detailNumber(row.accessCount),
    sessionId: detailText(row.sessionId),
    writeReason: detailText(row.writeReason),
  };
}

function edgeOf(value: unknown): MemoryEdge | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const from = detailText(row.from).trim();
  const to = detailText(row.to).trim();
  if (from === "" || to === "") return null;
  return {
    from,
    to,
    rel: detailText(row.rel).trim(),
    dangling: detailFlag(row.dangling, false),
  };
}

function versionOf(value: unknown): MemoryVersion | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const version = detailNumber(row.version);
  if (version <= 0) return null;
  return {
    version,
    action: detailWord(
      row.action,
      VERSION_ACTIONS,
      "update",
    ) as MemoryVersion["action"],
    at: detailNumber(row.at),
    reason: detailText(row.reason),
    sessionId: detailText(row.sessionId),
    summary: detailText(row.summary),
  };
}

export function memoryFigureOf(details: unknown): MemoryFigure | null {
  return figureOf(
    details,
    STATUSES,
    (figure: MemoryFigure) => ({
      kind: detailWord(figure.kind, KINDS, "get") as MemoryFigure["kind"],
      scope: detailWord(figure.scope, SCOPES, "all") as ReadScope,
      query: detailText(figure.query),
      concepts: detailList<unknown>(figure.concepts)
        .map(conceptOf)
        .filter((entry): entry is Concept => entry !== null),
      total: detailNumber(figure.total),
      held: detailNumber(figure.held),
      links: detailNumber(figure.links),
      version: detailNumber(figure.version),
      versions: detailList<unknown>(figure.versions)
        .map(versionOf)
        .filter((entry): entry is MemoryVersion => entry !== null),
      edges: detailList<unknown>(figure.edges)
        .map(edgeOf)
        .filter((entry): entry is MemoryEdge => entry !== null),
      error: detailText(figure.error),
      reason: detailText(figure.reason),
    }),
    ["concepts"],
  );
}

export function memoryRowsOf(figure: MemoryFigure | null): ToolPaintRow[] {
  if (figure === null) return [];

  // A tie is its own row, and the row says which way it runs and whether it
  // leads to a record at all.
  if (figure.kind === "graph")
    return figure.edges.slice(0, ANSWER_ROWS).map((edge) => ({
      key: `${edge.from}→${edge.to}`,
      primary: `${titleOf(edge.from)} → ${titleOf(edge.to)}`,
      secondary: [edge.rel, edge.dangling ? "no such record" : ""]
        .filter((part) => part !== "")
        .join(" · "),
      badge: edge.dangling ? "dangling" : "",
      members: [],
      trailing: "",
    }));

  if (figure.kind === "history")
    return figure.versions.slice(0, HISTORY_ROWS).map((version) => ({
      key: `v${String(version.version)}`,
      primary: `v${String(version.version)} ${version.action}`,
      secondary: [version.at > 0 ? relativeAge(new Date(version.at)) : ""]
        .filter((part) => part !== "")
        .join(" · "),
      badge: "",
      members: version.reason === "" ? [] : [version.reason],
      trailing: "",
    }));

  return figure.concepts.slice(0, ANSWER_ROWS).map((concept) => ({
    key: concept.name,
    primary: titleOf(concept.name),
    secondary: [slugOf(concept.kind, concept.name), concept.scope]
      .filter((part) => part !== "")
      .join(" · "),
    badge: kindLabel(concept.kind),

    members: concept.summary === "" ? [] : [concept.summary],
    trailing: isBuiltinPage(concept)
      ? "built-in"
      : concept.version > 0
        ? `v${String(concept.version)}`
        : concept.updatedAt > 0
          ? new Date(concept.updatedAt).toISOString().slice(0, 10)
          : "",
  }));
}

export function memoryChipsOf(figure: MemoryFigure | null): ToolRowCell[] {
  if (figure === null) return [];
  const search = figure.kind === "search";
  return [
    ...chip("scope", figure.scope),
    ...(search ? chip("matched", figure.total) : []),
    ...(figure.kind === "catalog" ? chip("listed", figure.total) : []),
    ...(figure.kind === "history"
      ? chip("versions", figure.versions.length)
      : []),
    ...(figure.kind === "graph"
      ? [
          ...chip("ties", figure.edges.length === 0 ? figure.total : figure.edges.length),
          ...chip(
            "nowhere",
            figure.edges.filter((edge) => edge.dangling).length,
          ),
        ]
      : []),
    ...chipWhen(
      figure.version > 0 && figure.kind !== "search",
      "version",
      `v${String(figure.version)}`,
    ),
  ];
}
