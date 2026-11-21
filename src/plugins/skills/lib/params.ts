import { Type } from "typebox";

import { ANSWER_ROWS, EDGE_ROWS } from "../constants";
import type { StoreOutcome } from "./store";
import type {
  SkillFigureEdge,
  SkillFigurePage,
  SkillHit,
  SkillLink,
  SkillRow,
  SkillShelf,
  SkillsFigure,
} from "../types";

export const nameParam = (note: string) =>
  Type.String({
    description: `the skill's name, exactly as the index prints it — ${note}`,
  });

export const pageOf = (
  row: SkillRow,
  extra: Partial<SkillFigurePage> = {},
): SkillFigurePage => ({
  name: row.name,
  description: row.description,
  origin: row.origin,
  plugin: row.plugin,
  reason: row.reason,
  related: [...row.related],
  snippet: "",
  version: row.version,
  ...extra,
});

export const pagesOf = (
  rows: readonly SkillRow[],
  limit: number = ANSWER_ROWS,
): SkillFigurePage[] => rows.slice(0, limit).map((row) => pageOf(row));

export const hitPagesOf = (
  hits: readonly SkillHit[],
  limit: number = ANSWER_ROWS,
): SkillFigurePage[] =>
  hits.slice(0, limit).map((hit) => pageOf(hit.row, { snippet: hit.snippet }));

export const edgesOf = (
  links: readonly SkillLink[],
  limit: number = EDGE_ROWS,
): SkillFigureEdge[] =>
  links.slice(0, limit).map((link) => ({
    from: link.from,
    to: link.to,
    kind: link.kind,
    dangling: link.dangling,
  }));

export const figureOf = (
  kind: SkillsFigure["kind"],
  shelf: SkillShelf,
  parts: Partial<SkillsFigure> = {},
): SkillsFigure => ({
  status: "ok",
  kind,
  query: "",
  held: shelf.rows.length,
  found: 0,
  shipped: shelf.built,
  kept: shelf.written,
  pages: [],
  edges: [],
  names: [],
  links: 0,
  dangling: 0,
  version: 0,
  error: shelf.error,
  ...parts,
});

export const outcomeStatusOf = (
  outcome: StoreOutcome,
): SkillsFigure["status"] =>
  outcome.status === "written" || outcome.status === "forgotten"
    ? "ok"
    : outcome.status === "conflict"
      ? "conflict"
      : outcome.status === "not-found"
        ? "not-found"
        : "rejected";

export const outcomeErrorOf = (outcome: StoreOutcome): string =>
  outcome.status === "conflict"
    ? outcome.why
    : outcome.status === "rejected"
      ? outcome.error
      : "";

export const outcomeVersionOf = (outcome: StoreOutcome): number => {
  if (outcome.status === "written" || outcome.status === "forgotten")
    return outcome.version;
  if (outcome.status === "conflict") return outcome.current?.version ?? 0;
  return 0;
};

export const outcomePageOf = (outcome: StoreOutcome): SkillFigurePage[] =>
  outcome.status === "conflict" && outcome.current !== null
    ? [pageOf(outcome.current)]
    : [];
