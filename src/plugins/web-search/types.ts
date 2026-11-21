import type { Headline, NewsStatus } from "./lib/googleNews/types";
import type {
  DuckDuckGoResult,
  DuckDuckGoStatus,
} from "./lib/duckduckgo/types";

export interface WebSearchParams {
  query: string;
  limit?: number;
}

export interface WebSearchDetails {
  status: DuckDuckGoStatus;

  query: string;

  results: DuckDuckGoResult[];

  count: number;

  elapsedMs: number;
}

export interface NewsSearchParams {
  query: string;
  when?: string;
  limit?: number;
}

export interface NewsSearchDetails {
  status: NewsStatus;

  query: string;

  window: string;

  headlines: Headline[];

  count: number;

  notShown: number;

  error: string;

  elapsedMs: number;

  cached: boolean;
}

export type { DuckDuckGoResult as WebSearchResult };
export type { Headline };
