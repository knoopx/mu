import {
  pageExitWords,
  readPage,
  type PageWords,
} from "../../../../utils/pageRead";
import { SEARCH_TIMEOUT_MS } from "./constants";

class BrowserMissingError extends Error {
  constructor(bin: string) {
    super(
      `The DuckDuckGo engine needs the \`${bin}\` headless browser on PATH — install it to enable search.`,
    );
    this.name = "BrowserMissingError";
  }
}

class SearchCancelledError extends Error {
  constructor() {
    super("The search was cancelled.");
    this.name = "SearchCancelledError";
  }
}

const words: PageWords = {
  missing: (bin) => new BrowserMissingError(bin),
  cancelled: () => new SearchCancelledError(),
  failed: (code, detail) =>
    new Error(pageExitWords("Search failed", code, detail)),
};

export interface EvalPageRequest {
  url: string;
  script: string;
  signal?: AbortSignal;
  bin?: string;
  timeoutMs?: number;
}

export async function evalPage({
  url,
  script,
  signal,
  bin,
  timeoutMs = SEARCH_TIMEOUT_MS,
}: EvalPageRequest): Promise<string> {
  return readPage({
    url,
    command: ["--eval", script],
    subject: "search",
    words,
    bin,
    signal,
    timeoutMs,
  });
}
