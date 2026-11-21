import { humanCount } from "../format";
import { cells } from "./contract";
import type { GithubKindWords } from "./contract";

const entryCount = (shown: number, total: number): string => {
  const word = total === 1 ? "entry" : "entries";
  if (shown >= total) return `${humanCount(String(total))} ${word}`;
  return `${humanCount(String(shown))} of ${humanCount(String(total))} ${word}`;
};

export const treeWords: GithubKindWords = {
  unit: "entry",
  target: "",
  running: "listing the folder",
  emptyShort: "the folder is empty",
  emptyNote: (call) =>
    `${call.path === "" ? call.repo : call.path} has no entries`,
  columns: (_call, row) =>
    cells(row, [
      ["name", row.name],
      ["type", row.state],
      ["size", row.figure],
      ["path", row.detail],
    ]),
  title: () => "",
  facts: () => [],

  headerFacts: (call) =>
    call.total === 0 ? [] : [entryCount(call.rows.length, call.total)],
  state: () => null,
  body: "none",
};
