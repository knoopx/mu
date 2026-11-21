export interface Headline {
  rank: number;

  title: string;

  source: string;

  url: string;

  host: string;

  published: string;
}

export type NewsStatus = "ok" | "no-results" | "failed";

export interface NewsOutcome {
  status: NewsStatus;

  query: string;

  window: string;

  headlines: Headline[];

  notShown: number;

  text: string;

  error: string;

  elapsedMs: number;

  cached: boolean;
}

export interface NewsSearchInput {
  query: string;

  when?: string;

  limit?: number;

  signal?: AbortSignal;
}
