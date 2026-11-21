import type { SEARCH_KINDS } from "./constants";

export type GithubStatus = "ok" | "empty" | "failed" | "unsupported" | "binary";

export type GithubKind =
  | "repo"
  | "file"
  | "tree"
  | "pr"
  | "issue"
  | "release"
  | "releases"
  | "commit"
  | "search"
  | "user";

export interface GithubField {
  label: string;
  value: string;
}

export interface GithubRow {
  rank: number;
  name: string;
  detail: string;
  state: string;
  figure: string;
}

export interface GithubRate {
  limit: number;
  remaining: number;
}

export interface GithubCall {
  status: GithubStatus;
  kind: GithubKind;

  repo: string;

  ref: string;

  path: string;

  target: string;

  query: string;

  fields: GithubField[];
  rows: GithubRow[];

  omitted: number;

  body: string;

  bodyOmitted: number;

  total: number;

  cached: boolean;
  ms: number;
  rate: GithubRate;

  error: string;
}

export type GithubBlank = Omit<
  GithubCall,
  | "status"
  | "error"
  | "cached"
  | "ms"
  | "rate"
  | "fields"
  | "rows"
  | "body"
  | "total"
  | "omitted"
  | "bodyOmitted"
>;

export interface GithubScope {
  owner?: string;
  repo?: string;
  ref?: string;
  path?: string;
  target?: string;
  query?: string;
}

export type SearchKind = (typeof SEARCH_KINDS)[number];

export interface GithubRepoParams {
  owner: string;
  repo: string;
  refresh?: boolean;
}

export interface GithubFileParams extends GithubRepoParams {
  path: string;
  ref?: string;
}

export interface GithubTreeParams extends GithubRepoParams {
  path?: string;
  ref?: string;
}

export interface GithubPullParams extends GithubRepoParams {
  number: number;
  files?: boolean;
}

export interface GithubIssueParams extends GithubRepoParams {
  number: number;
  limit?: number;
}

export interface GithubReleaseParams extends GithubRepoParams {
  tag?: string;
  limit?: number;
}

export interface GithubCommitParams extends GithubRepoParams {
  sha: string;
}

export interface GithubSearchParams {
  query: string;
  kind?: SearchKind;
  limit?: number;
  refresh?: boolean;
}

export interface GithubUserParams {
  login: string;
  refresh?: boolean;
}
