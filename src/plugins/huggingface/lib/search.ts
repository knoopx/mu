import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "../constants";
import { readJson } from "./http";
import { keptTags } from "./tags";
import { dateOf } from "../../core/lib/utils/measures";
import { bounded } from "../../core/lib/utils/limits";
import { hfSearchUrl, tagOf } from "./urls";
import type { ModelHit, ModelSort, SearchFigure } from "../types";

interface HfSearchEntry {
  id?: string;
  modelId?: string;
  author?: string;
  downloads?: number;
  likes?: number;
  tags?: string[];
  pipeline_tag?: string;
  library_name?: string;
  createdAt?: string;
  gated?: boolean | string;
  private?: boolean;
}

const TAGS_KEPT = 5;

export interface SearchInput {
  query: string;
  limit?: number;
  sort?: ModelSort;
  tag?: string;
  signal?: AbortSignal;
  load?: Parameters<typeof readJson>[0]["load"];
}

export const clampSearchLimit = (limit: number | undefined): number =>
  bounded(limit, DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT);

const countOf = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.round(value))
    : 0;

const tagsOf = (tags: string[] | undefined): string[] =>
  keptTags(tags, TAGS_KEPT);

export function hitsOf(payload: unknown): ModelHit[] {
  const entries = Array.isArray(payload) ? (payload as HfSearchEntry[]) : [];
  const hits: ModelHit[] = [];

  for (const entry of entries) {
    const name = (entry?.modelId ?? entry?.id ?? "").trim();
    if (name === "") continue;
    hits.push({
      name,
      author: (entry.author ?? name.split("/")[0] ?? "").trim(),
      downloads: countOf(entry.downloads),
      likes: countOf(entry.likes),
      pipeline: (entry.pipeline_tag ?? "").trim(),
      library: (entry.library_name ?? "").trim(),
      tags: tagsOf(entry.tags),
      createdAt: dateOf(entry.createdAt),

      gated:
        entry.gated === true ||
        (typeof entry.gated === "string" && entry.gated !== ""),
      url: `https://huggingface.co/${name}`,
    });
  }
  return hits;
}

export async function searchModels({
  query,
  limit,
  sort,
  tag,
  signal,
  load,
}: SearchInput): Promise<SearchFigure> {
  const trimmed = query.trim();
  const filter = tagOf(tag);
  const sortAs: ModelSort = sort ?? "downloads";

  if (trimmed === "")
    return {
      status: "failed",
      query: "",
      sort: sortAs,
      tag: filter,
      hits: [],
      notShown: 0,
      error: "missing required parameter: query",
      elapsedMs: 0,
      cached: false,
    };

  const max = clampSearchLimit(limit);
  const read = await readJson<unknown>({
    url: hfSearchUrl(trimmed, max, sortAs, filter),
    signal,
    load,
  });

  if (read.status !== "ok")
    return {
      status: read.status === "not-found" ? "no-results" : read.status,
      query: trimmed,
      sort: sortAs,
      tag: filter,
      hits: [],
      notShown: 0,
      error: read.error,
      elapsedMs: read.elapsedMs,
      cached: false,
    };

  const hits = hitsOf(read.value);
  return {
    status: hits.length === 0 ? "no-results" : "ok",
    query: trimmed,
    sort: sortAs,
    tag: filter,
    hits,
    notShown: Math.max(0, hits.length - max),
    error: "",
    elapsedMs: read.elapsedMs,
    cached: read.cached,
  };
}
