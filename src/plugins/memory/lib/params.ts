import { Type } from "typebox";

import { definedFields } from "../../core/lib/agent/toolParams";
import { RELATED_LIMIT, REASON_MAX, RECORD_MAX_CHARS, SUMMARY_MAX } from "../constants";
import { MEMORY_KINDS } from "./kinds";
import type { MemoryFigure, MemoryKind, ReadScope } from "../types";
import type { WriteOutcome } from "./store";

export const readScopeParam = (note: string) =>
  Type.Optional(
    Type.Union(
      [Type.Literal("all"), Type.Literal("global"), Type.Literal("project")],
      { description: note },
    ),
  );

export const writeScopeParam = Type.Optional(
  Type.Union([Type.Literal("project"), Type.Literal("global")], {
    description:
      "`project` is the default and is this folder's memory. `global` is the user's own memory, and must be named to be written.",
  }),
);

export const nameParam = (note: string) =>
  Type.String({
    minLength: 1,
    maxLength: 100,
    description: note,
  });

export const versionParam = Type.Number({
  minimum: 1,
  description:
    "The version the read answered with. A mismatch is refused, and the answer carries the record as it now stands, so re-read and re-apply.",
});

export const reasonParam = Type.String({
  minLength: 1,
  maxLength: REASON_MAX,
  description:
    "Why this is worth keeping, or why it changed. A record with no reason cannot be defended later.",
});

export const summaryParam = Type.String({
  minLength: 1,
  maxLength: SUMMARY_MAX,
  description:
    "One line that routes: what a future thread should infer from this record without opening it. The index shows this and nothing else.",
});

export const detailsParam = Type.String({
  minLength: 1,
  maxLength: RECORD_MAX_CHARS,
  description:
    "The whole record. Put the exact command, the evidence and the caveats here. For a `skill` page this is the page: the steps, their order, the traps, and the reason it is worth keeping. The index does not show it, so it is read only when the record is opened.",
});

export const tagsParam = Type.Optional(
  Type.Array(Type.String({ maxLength: 40 }), {
    maxItems: 20,
    description:
      "Lowercase tags, the words a future search would use. At most 20.",
  }),
);

export const attributesParam = Type.Optional(
  Type.Array(
    Type.Object(
      {
        label: Type.String({ maxLength: 40 }),
        value: Type.String({ maxLength: 200 }),
      },
      { description: 'One labelled fact: `{label: "email", value: "…"}`.' },
    ),
    {
      maxItems: 12,
      description:
        "Labelled facts, such as `email`, `slack`, `repo` or `runbook`. These are searched, so a person's address is how she is found.",
    },
  ),
);

export const linksParam = Type.Optional(
  Type.Array(
    Type.Object(
      {
        to: Type.String({ maxLength: 100 }),
        rel: Type.String({ maxLength: 60 }),
      },
      { description: 'One relation: `{to: "stripe", rel: "blocks"}`.' },
    ),
    {
      maxItems: 30,
      description:
        "Links to other records by their slug. The other end may not exist yet. The link is resolved when the record is read, and the panel says when it leads nowhere.",
    },
  ),
);

const KIND_WORDS = MEMORY_KINDS.join(", ");

export const kindParam = (note: string) =>
  Type.Optional(
    Type.String({
      minLength: 2,
      maxLength: 20,
      description: `${note} One of: ${KIND_WORDS}. A page of instructions for one kind of task is \`skill\`.`,
    }),
  );

export const kindsParam = Type.Optional(
  Type.Array(Type.String({ maxLength: 20 }), {
    maxItems: MEMORY_KINDS.length,
    description: `Cut the answer to these kinds: ${KIND_WORDS}. ["skill"] is every page of instructions, built-in or kept.`,
  }),
);

export const kindsOf = (given: unknown): MemoryKind[] | null => {
  if (!Array.isArray(given)) return null;
  const asked = given
    .map((word) => (typeof word === "string" ? word.trim().toLowerCase() : ""))
    .filter((word) => MEMORY_KINDS.some((kind) => kind === word));
  return asked.length === 0 ? null : (asked as MemoryKind[]);
};

export const scopeOfRead = (
  value: unknown,
  fallback: ReadScope = "all",
): ReadScope =>
  value === "all" || value === "global" || value === "project"
    ? value
    : fallback;

export const scopeOfWrite = (value: unknown): "global" | "project" =>
  value === "global" ? "global" : "project";

export const writeFieldsOf = (given: {
  details?: unknown;
  kind?: unknown;
  tags?: unknown;
  attributes?: unknown;
  links?: unknown;
  importance?: unknown;
}): Record<string, unknown> =>
  definedFields({
    details: given.details,
    kind: given.kind,
    tags: given.tags,
    attributes: given.attributes,
    links: given.links,
    importance: given.importance,
  });

export function figureFrom(
  outcome: WriteOutcome,
  kind: MemoryFigure["kind"],
  scope: ReadScope,
  counts: { held: number; links: number },
  extra: Partial<MemoryFigure> = {},
): MemoryFigure {
  return {
    status: outcome.status === "ok" ? "ok" : outcomeStatus(outcome.status),
    kind,
    scope,
    query: "",
    concepts: outcome.concept === null ? [] : [outcome.concept],
    total: outcome.concept === null ? 0 : 1,
    held: counts.held,
    links: counts.links,
    version: outcome.concept?.version ?? 0,
    versions: [],
    edges: [],
    error: outcome.error,
    reason: outcome.concept?.writeReason ?? "",
    ...extra,
  };
}

const outcomeStatus = (
  status: WriteOutcome["status"],
): MemoryFigure["status"] => {
  if (status === "not-found" || status === "conflict" || status === "rejected")
    return status;
  if (status === "ok") return "ok";
  return "failed";
};
