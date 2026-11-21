import { readCache, writeCache } from "../../core/lib/utils/datedCache";
import { writeOutputFile } from "../../../utils/outputFiles";
import { capPage, pageTextOf } from "./clean";
import { fetchPageText } from "./browser";
import { targetOf } from "./target";
import {
  CACHE_NAMESPACE,
  CACHE_TTL_MS,
  MAX_PREVIEW_LINES,
  WHOLE_PAGE_PREFIX,
  WHOLE_PAGE_SUFFIX,
} from "../constants";
import type { WebFetchDetails, WebFetchTarget } from "../types";

interface CachedPage {
  page: string;
}

function excerptOf(lines: string[]): string[] {
  return lines.filter((line) => line.trim() !== "").slice(0, MAX_PREVIEW_LINES);
}

/**
 * A cut page is kept whole in a temp file, so the agent can read the rest of it
 * without fetching the page again. A page read is not failed by that file being
 * unwritable, so a failed write answers with no path.
 */
async function wholePageOf(page: string): Promise<string | undefined> {
  try {
    return await writeOutputFile(WHOLE_PAGE_PREFIX, WHOLE_PAGE_SUFFIX, page);
  } catch {
    return undefined;
  }
}

async function settled(
  target: WebFetchTarget,
  page: string,
  cached: boolean,
  elapsedMs: number,
): Promise<WebFetchDetails> {
  const lines = page === "" ? [] : page.split("\n");
  const capped = capPage(page);

  return {
    ...target,
    status: page === "" ? "empty" : "ok",
    page: capped.text,
    chars: page.length,
    lines: lines.length,
    truncated: capped.truncated,
    fullPath: capped.truncated ? await wholePageOf(page) : undefined,
    cached,
    excerpt: excerptOf(lines),
    elapsedMs,
  };
}

export type PageLoader = (url: string, signal?: AbortSignal) => Promise<string>;

export interface WebFetchInput {
  url: string;
  signal?: AbortSignal;

  load?: PageLoader;
}

export async function fetchWebPage({
  url,
  signal,
  load = fetchPageText,
}: WebFetchInput): Promise<WebFetchDetails> {
  const target = targetOf(url);
  const started = Date.now();

  const hit = await readCache<CachedPage>(
    CACHE_NAMESPACE,
    target.url,
    CACHE_TTL_MS,
  );
  if (hit !== null)
    return settled(target, hit.value.page, true, Date.now() - started);

  const page = pageTextOf(await load(target.url, signal));

  if (page !== "")
    await writeCache(CACHE_NAMESPACE, target.url, {
      page,
    } satisfies CachedPage);

  return settled(target, page, false, Date.now() - started);
}
