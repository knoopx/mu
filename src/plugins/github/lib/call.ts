import type {
  GithubBlank,
  GithubCall,
  GithubField,
  GithubKind,
  GithubRate,
  GithubRow,
  GithubScope,
  GithubStatus,
} from "../types";

const NO_RATE: GithubRate = { limit: 0, remaining: 0 };

const repoName = (owner = "", repo = ""): string => {
  const who = owner.trim();
  const what = repo.trim();
  if (what === "") return who;
  return who === "" ? what : `${who}/${what}`;
};

export function blankCall(kind: GithubKind, scope: GithubScope): GithubBlank {
  return {
    kind,
    repo: repoName(scope.owner, scope.repo),
    ref: (scope.ref ?? "").trim(),
    path: (scope.path ?? "").trim(),
    target: (scope.target ?? "").trim(),
    query: (scope.query ?? "").trim(),
  };
}

export interface GithubFound {
  fields?: GithubField[];
  rows?: GithubRow[];
  omitted?: number;
  body?: string;
  bodyOmitted?: number;
  total?: number;
  cached?: boolean;
  ms?: number;
  rate?: GithubRate;
}

export function answered(
  blank: GithubBlank,
  status: GithubStatus,
  error: string,
  found: GithubFound = {},
): GithubCall {
  return {
    ...blank,
    status,
    fields: found.fields ?? [],
    rows: found.rows ?? [],
    omitted: found.omitted ?? 0,
    body: found.body ?? "",
    bodyOmitted: found.bodyOmitted ?? 0,
    total: found.total ?? 0,
    cached: found.cached ?? false,
    ms: found.ms ?? 0,
    rate: found.rate ?? NO_RATE,
    error,
  };
}

export const refused = (
  blank: GithubBlank,
  error: string,
  status: GithubStatus = "failed",
): GithubCall => answered(blank, status, error);

export function fieldList(
  entries: readonly (readonly [string, string | number | undefined])[],
): GithubField[] {
  const fields: GithubField[] = [];
  for (const [label, value] of entries) {
    const text = String(value ?? "").trim();
    if (text !== "") fields.push({ label, value: text });
  }
  return fields;
}

export type GithubRowDraft = Omit<GithubRow, "rank">;

export function rankedRows(
  rows: readonly GithubRowDraft[],
  cap: number,
): { rows: GithubRow[]; omitted: number } {
  const kept = rows.slice(0, cap).map((row, index) => ({
    ...row,
    rank: index + 1,
  }));
  return { rows: kept, omitted: Math.max(0, rows.length - kept.length) };
}

export function bodyOf(
  text: string,
  max: number,
): { body: string; omitted: number } {
  const trimmed = text.trim();
  if (trimmed.length <= max) return { body: trimmed, omitted: 0 };
  return { body: trimmed.slice(0, max), omitted: trimmed.length - max };
}
