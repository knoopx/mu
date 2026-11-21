import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "../../constants";
import { readJson } from "../registry/http";
import { bounded } from "../../../core/lib/utils/limits";
import { npmSearchUrl, packagePageUrl } from "../registry/urls";
import type { PackageHit, SearchFigure } from "../../types";

interface NpmSearchInput {
  query: string;
  limit?: number;
  signal?: AbortSignal;
  load?: Parameters<typeof readJson>[0]["load"];
}

interface NpmSearchEntry {
  score?: { final?: number };
  package?: {
    name?: string;
    version?: string;
    description?: string;
    date?: string;
    publisher?: { username?: string };
    maintainers?: { username?: string }[];
  };
}

interface NpmSearchPayload {
  objects?: NpmSearchEntry[];
  total?: number;
}

export const clampSearchLimit = (limit: number | undefined): number =>
  bounded(limit, DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT);

export function totalOf(payload: NpmSearchPayload | null): number {
  const total = payload?.total;
  return typeof total === "number" && Number.isFinite(total) ? total : -1;
}

export function hitsOf(payload: NpmSearchPayload | null): PackageHit[] {
  const entries = Array.isArray(payload?.objects) ? payload.objects : [];
  const hits: PackageHit[] = [];

  for (const entry of entries) {
    const name = entry?.package?.name?.trim() ?? "";
    if (name === "") continue;
    hits.push({
      name,
      version: entry.package?.version?.trim() ?? "",
      description: (entry.package?.description ?? "")
        .replace(/\s+/g, " ")
        .trim(),
      publishedAt: entry.package?.date ?? "",
      publisher: entry.package?.publisher?.username?.trim() ?? "",
      score:
        typeof entry?.score?.final === "number" &&
        Number.isFinite(entry.score.final)
          ? Math.round(entry.score.final * 100) / 100
          : 0,
      url: packagePageUrl("npm", name),
    });
  }
  return hits;
}

export async function searchNpm({
  query,
  limit,
  signal,
  load,
}: NpmSearchInput): Promise<SearchFigure> {
  const trimmed = query.trim();
  if (trimmed === "") {
    return {
      status: "failed",
      source: "npm",
      query: "",
      hits: [],
      shown: 0,
      notShown: 0,
      total: 0,
      error: "missing required parameter: query",
      elapsedMs: 0,
      cached: false,
    };
  }

  const max = clampSearchLimit(limit);
  const read = await readJson<NpmSearchPayload>({
    url: npmSearchUrl(trimmed, max),
    signal,
    load,
  });

  if (read.status !== "ok")
    return {
      status: read.status === "not-found" ? "no-results" : read.status,
      source: "npm",
      query: trimmed,
      hits: [],
      shown: 0,
      notShown: 0,
      total: 0,
      error: read.error,
      elapsedMs: read.elapsedMs,
      cached: false,
    };

  const hits = hitsOf(read.value);
  return {
    status: hits.length === 0 ? "no-results" : "ok",
    source: "npm",
    query: trimmed,
    hits,
    shown: hits.length,
    notShown: Math.max(0, hits.length - max),
    total: totalOf(read.value),
    error: "",
    elapsedMs: read.elapsedMs,
    cached: read.cached,
  };
}
