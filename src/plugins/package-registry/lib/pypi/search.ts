import { readHtml } from "../registry/http";
import { pypiSearchUrl } from "../registry/urls";
import type { PackageHit, SearchFigure } from "../../types";

interface PypiSearchInput {
  query: string;
  limit?: number;
  signal?: AbortSignal;
  load?: Parameters<typeof readHtml>[0]["load"];
}

const SNIPPET =
  /<a[^>]*class="[^"]*package-snippet[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
const VERSION = /package-snippet__version[^>]*>([^<]*)</;
const TITLE = /package-snippet__title[^>]*>([\s\S]*?)<\/h3>/;
const DESCRIPTION = /package-snippet__description[^>]*>([^<]*)</;

const tagless = (html: string): string =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function hitsOf(html: string): PackageHit[] {
  const hits: PackageHit[] = [];

  for (const match of html.matchAll(SNIPPET)) {
    const href = match[1] ?? "";
    const inner = match[2] ?? "";
    const title = TITLE.exec(inner)?.[1] ?? inner;
    const version = (VERSION.exec(inner)?.[1] ?? "").trim();
    const name = tagless(title)
      .replace(
        new RegExp(`${version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
        "",
      )
      .trim();
    if (name === "") continue;

    hits.push({
      name,
      version,
      description: tagless(DESCRIPTION.exec(inner)?.[1] ?? ""),
      publishedAt: "",
      publisher: "",
      score: 0,
      url: href.startsWith("http")
        ? href
        : `https://pypi.org${href.startsWith("/") ? "" : "/"}${href}`,
    });
  }
  return hits;
}

export async function searchPypi({
  query,
  limit,
  signal,
  load,
}: PypiSearchInput): Promise<SearchFigure> {
  const trimmed = query.trim();
  const max =
    limit === undefined || !Number.isFinite(limit)
      ? 10
      : Math.max(1, Math.floor(limit));

  if (trimmed === "")
    return {
      status: "failed",
      source: "pypi",
      query: "",
      hits: [],
      shown: 0,
      notShown: 0,
      total: 0,
      error: "missing required parameter: query",
      elapsedMs: 0,
      cached: false,
    };

  const read = await readHtml({
    url: pypiSearchUrl(trimmed),
    signal,
    load,
  });

  if (read.status !== "ok")
    return {
      status: read.status === "not-found" ? "no-results" : read.status,
      source: "pypi",
      query: trimmed,
      hits: [],
      shown: 0,
      notShown: 0,
      total: 0,
      error: read.error,
      elapsedMs: read.elapsedMs,
      cached: false,
    };

  const found = hitsOf(read.value ?? "");
  const hits = found.slice(0, max);

  return {
    status: hits.length === 0 ? "no-results" : "ok",
    source: "pypi",
    query: trimmed,
    hits,
    shown: hits.length,
    notShown: Math.max(0, found.length - max),

    total: -1,
    error: "",
    elapsedMs: read.elapsedMs,
    cached: read.cached,
  };
}
