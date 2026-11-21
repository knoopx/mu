import { blankCall, refused } from "../../call";
import type { GithubBlank, GithubCall, GithubKind } from "../../../types";
import type { GithubReply, RequestOptions } from "../client";

export interface GithubReadInput {
  owner?: string;
  repo?: string;
  ref?: string;
  path?: string;
  number?: number;
  sha?: string;
  tag?: string;
  login?: string;
  query?: string;
  kind?: string;
  limit?: number;
  files?: boolean;
  refresh?: boolean;
  signal?: AbortSignal;
}

export const optionsOf = (input: GithubReadInput): RequestOptions => ({
  signal: input.signal,
  refresh: input.refresh,
});

export function repoPath(owner = "", repo = ""): string {
  const who = (owner ?? "").trim();
  const what = (repo ?? "").trim();
  if (who === "" || what === "") return "";
  return `repos/${encodeURIComponent(who)}/${encodeURIComponent(what)}`;
}

export const repoLabel = (input: GithubReadInput): string =>
  `${(input.owner ?? "").trim()}/${(input.repo ?? "").trim()}`;

export const refQuery = (ref = ""): string => {
  const wanted = (ref ?? "").trim();
  return wanted === "" ? "" : `?ref=${encodeURIComponent(wanted)}`;
};

export const rawRef = (ref = ""): string =>
  (ref ?? "").trim() === "" ? "HEAD" : (ref ?? "").trim();

export function needRepo(
  input: GithubReadInput,
  kind: GithubKind,
): { blank: GithubBlank; answer: GithubCall | null } {
  const blank = blankCall(kind, input);
  if (repoPath(input.owner, input.repo) !== "") return { blank, answer: null };
  return {
    blank,
    answer: refused(blank, "missing required parameters: owner and repo"),
  };
}

export const costsOf = (reply: GithubReply) => ({
  cached: reply.cached,
  ms: reply.ms,
  rate: reply.rate,
});

export function refusedBy(
  reply: GithubReply,
  blank: GithubBlank,
): GithubCall | null {
  if (reply.status === "ok") return null;
  return refused(blank, reply.error, reply.status);
}
