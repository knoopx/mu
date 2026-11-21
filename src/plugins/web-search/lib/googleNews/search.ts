import { fetchText, type BytesReply } from "../../../core/lib/net/bytes";
import {
  asText,
  readSource,
  refusalOf,
} from "../../../core/lib/net/sourceRead";
import { bounded } from "../../../core/lib/utils/limits";
import {
  DEFAULT_NEWS_LIMIT,
  DEFAULT_NEWS_WINDOW,
  MAX_NEWS_LIMIT,
  NEWS_CACHE_NAMESPACE,
  NEWS_EMPTY,
  NEWS_HEADERS,
  NEWS_TTL_MS,
  NEWS_WINDOW_PATTERN,
  REQUEST_TIMEOUT_MS,
} from "./constants";
import { feedItemsOf, feedUrl, headlinesOf } from "./extract";
import { headlinesText, windowPhrase } from "./text";
import type { NewsOutcome, NewsSearchInput } from "./types";

export type FeedLoader = (
  url: string,
  headers: Readonly<Record<string, string>>,
  signal?: AbortSignal,
) => Promise<BytesReply>;

const fetchFeed: FeedLoader = (url, headers, signal) =>
  fetchText({ url, headers, timeoutMs: REQUEST_TIMEOUT_MS, signal });

export interface NewsWindow {
  window: string;
  error: string;
}

export function windowOf(raw: string | undefined): NewsWindow {
  const window = (raw ?? "").trim().toLowerCase();
  if (window === "") return { window: DEFAULT_NEWS_WINDOW, error: "" };
  if (!NEWS_WINDOW_PATTERN.test(window))
    return {
      window,
      error: `that is not a window: “${window}” — the feed reads a count of days or weeks (1d, 7d, 30d)`,
    };
  return { window, error: "" };
}

export async function searchNews({
  query,
  when,
  limit,
  signal,
  load = fetchFeed,
}: NewsSearchInput & { load?: FeedLoader }): Promise<NewsOutcome> {
  const trimmed = query.trim();
  const started = Date.now();
  const max = bounded(limit, DEFAULT_NEWS_LIMIT, MAX_NEWS_LIMIT);

  const empty = (
    status: NewsOutcome["status"],
    error: string,
    window = "",
  ): NewsOutcome => ({
    status,
    query: trimmed,
    window,
    headlines: [],
    notShown: 0,
    text:
      status === "no-results"
        ? `No headlines for "${trimmed}" in ${windowPhrase(window)}: ${NEWS_EMPTY}.`
        : error,
    error,
    elapsedMs: Date.now() - started,
    cached: false,
  });

  if (trimmed === "")
    return empty("failed", "missing required parameter: query");

  const asked = windowOf(when);
  if (asked.error !== "") return empty("failed", asked.error, asked.window);

  const read = await readSource<string>({
    url: feedUrl(trimmed, asked.window),
    ...(signal === undefined ? {} : { signal }),
    load: (url, aborted) => load(url, NEWS_HEADERS, aborted),
    namespace: NEWS_CACHE_NAMESPACE,
    ttlMs: NEWS_TTL_MS,
    source: "the news feed",
    decode: asText,
    keep: (body) => body.includes("<item"),
  });

  if (read.status !== "ok") {
    const refusal = refusalOf(read, NEWS_EMPTY);
    return refusal.status === "not-found"
      ? empty("no-results", "", asked.window)
      : empty("failed", refusal.error, asked.window);
  }

  const body = read.value;
  if (body === null)
    return empty(
      "failed",
      "the feed answered with nothing in it",
      asked.window,
    );

  let items;
  try {
    items = feedItemsOf(body);
  } catch (error: unknown) {
    const why = error instanceof Error ? error.message : String(error);
    return empty("failed", why, asked.window);
  }

  if (items.length === 0) return empty("no-results", "", asked.window);

  const headlines = headlinesOf(items, max);

  return {
    status: "ok",
    query: trimmed,
    window: asked.window,
    headlines,
    notShown: items.length - headlines.length,
    text: headlinesText(trimmed, asked.window, headlines),
    error: "",
    elapsedMs: Date.now() - started,
    cached: read.cached,
  };
}
