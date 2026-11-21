import { humanCount } from "../format";
import { cells, factsShown } from "./contract";
import type { GithubKindWords } from "./contract";
import type { GithubCall, GithubRow } from "../../types";

type RowPart = "name" | "detail" | "state" | "figure";

const COLUMNS_OF_KIND: Readonly<
  Record<string, readonly (readonly [string, RowPart])[]>
> = {
  code: [
    ["path", "name"],
    ["repo", "detail"],
  ],
  issues: [
    ["title", "name"],
    ["state", "state"],
    ["where", "detail"],
    ["comments", "figure"],
  ],
  commits: [
    ["sha", "name"],
    ["message", "detail"],
    ["repo", "state"],
    ["author", "figure"],
  ],
  users: [
    ["login", "name"],
    ["bio", "detail"],
    ["type", "state"],
    ["counts", "figure"],
  ],
  repositories: [
    ["repo", "name"],
    ["description", "detail"],
    ["language", "state"],
    ["stars", "figure"],
  ],
};

const searchCells = (
  call: GithubCall,
  row: GithubRow,
): Record<string, string> => {
  const table = COLUMNS_OF_KIND[call.target] ?? COLUMNS_OF_KIND["repositories"];
  return cells(
    row,
    table.map(([column, part]) => [column, row[part]] as const),
  );
};

export const searchWords: GithubKindWords = {
  unit: "result",
  target: "kind",
  running: "searching GitHub",
  emptyShort: "no matches",
  emptyNote: (call) =>
    `no ${call.target} matches ${call.query === "" ? "(empty query)" : `“${call.query}”`}`,
  columns: searchCells,
  title: () => "",

  facts: () => factsShown([]),
  headerFacts: (call) =>
    call.total === 0 ? [] : [`${humanCount(String(call.total))} matched`],
  state: () => null,
  body: "none",
};
