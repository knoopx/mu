import { ftsTokensOf } from "../../core/lib/utils/fts";
import type { PluginSkill } from "../../core/lib/plugin/host";
import { OVERLAY_SNIPPET_CHARS, OVERLAY_WEIGHTS } from "../constants";
import { slugOf } from "./write";
import type { SkillHit, SkillRow } from "../types";

export const pagesOf = (sources: readonly PluginSkill[]): SkillRow[] =>
  sources.map((source) => pageOf(source));

function pageOf(source: PluginSkill): SkillRow {
  return {
    name: source.name,
    description: source.description,
    body: source.body,
    origin: "build",
    plugin: source.plugin,
    reason: "",
    sessionId: "",
    version: 1,
    createdAt: 0,
    updatedAt: 0,
    accessedAt: 0,
    accessCount: 0,

    related: [
      ...new Set(source.related.map(slugOf).filter((name) => name !== "")),
    ],
  };
}

export function searchOverlay(
  pages: readonly SkillRow[],
  query: string,
  limit: number,
): { hits: SkillHit[]; total: number } {
  const tokens = ftsTokensOf(query);
  if (tokens.length === 0) return { hits: [], total: 0 };

  const scored: { row: SkillRow; score: number; snippet: string }[] = [];
  for (const page of pages) {
    let score = 0;
    let first = "";
    for (const token of tokens) {
      const best = bestFieldOf(page, token);
      if (best === 0) continue;
      score += best;
      if (first === "") first = token;
    }
    if (score === 0) continue;
    scored.push({ row: page, score, snippet: snippetOf(page, first) });
  }

  scored.sort(
    (left, right) =>
      right.score - left.score || left.row.name.localeCompare(right.row.name),
  );

  return {
    hits: scored
      .slice(0, Math.max(1, limit))
      .map((entry) => ({ row: entry.row, snippet: entry.snippet })),
    total: scored.length,
  };
}

function bestFieldOf(page: SkillRow, token: string): number {
  const where = page.name.includes(token)
    ? OVERLAY_WEIGHTS.name
    : page.description.toLowerCase().includes(token)
      ? OVERLAY_WEIGHTS.description
      : page.body.toLowerCase().includes(token)
        ? OVERLAY_WEIGHTS.body
        : 0;
  return where;
}

function snippetOf(page: SkillRow, token: string): string {
  if (page.body === "") return "";
  const at = token === "" ? -1 : page.body.toLowerCase().indexOf(token);
  if (at < 0) return oneLineOf(page.body.slice(0, OVERLAY_SNIPPET_CHARS));

  const half = Math.floor(OVERLAY_SNIPPET_CHARS / 2);
  const from = Math.max(0, at - half);
  const to = Math.min(page.body.length, at + token.length + half);
  return [
    from > 0 ? "… " : "",
    oneLineOf(page.body.slice(from, to)),
    to < page.body.length ? " …" : "",
  ].join("");
}

const oneLineOf = (text: string): string => text.replace(/\s+/g, " ").trim();
