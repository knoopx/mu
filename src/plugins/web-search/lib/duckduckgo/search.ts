import { DEFAULT_RESULT_LIMIT, MAX_RESULT_LIMIT } from "./constants";
import { bounded } from "../../../core/lib/utils/limits";
import { evalPage } from "./browser";
import {
  EXTRACT_SCRIPT,
  normalizeResults,
  parseResults,
  searchUrl,
} from "./extract";
import { resultsText } from "./text";
import type { DuckDuckGoOutcome, DuckDuckGoSearchInput } from "./types";

const clampLimit = (limit: number | undefined): number =>
  bounded(limit, DEFAULT_RESULT_LIMIT, MAX_RESULT_LIMIT);

export async function searchDuckDuckGo({
  query,
  limit,
  signal,
}: DuckDuckGoSearchInput): Promise<DuckDuckGoOutcome> {
  const trimmed = query.trim();
  if (trimmed === "") throw new Error("The search query must not be empty.");

  const max = clampLimit(limit);
  const started = Date.now();
  const stdout = await evalPage({
    url: searchUrl(trimmed),
    script: EXTRACT_SCRIPT,
    signal,
  });
  const results = normalizeResults(parseResults(stdout), max);
  const elapsedMs = Date.now() - started;

  return {
    status: results.length === 0 ? "no-results" : "ok",
    query: trimmed,
    results,
    text: resultsText(trimmed, results),
    elapsedMs,
  };
}
