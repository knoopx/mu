export type WebFetchStatus = "ok" | "empty";

export interface WebFetchParams {
  url: string;
}

export interface WebFetchTarget {
  url: string;
  host: string;
}

export interface WebFetchDetails extends WebFetchTarget {
  status: WebFetchStatus;

  page: string;

  chars: number;
  lines: number;

  truncated: boolean;

  /** Where the whole page is kept, when the answer was cut short. */
  fullPath?: string;

  cached: boolean;

  excerpt: string[];

  elapsedMs: number;
}
