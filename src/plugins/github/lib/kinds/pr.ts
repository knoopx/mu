import { humanBranch, humanDated, humanPerson } from "../format";
import {
  changesetColumns,
  fact,
  factsShown,
  fieldNamed,
  stateOf,
} from "./contract";
import type { GithubKindWords } from "./contract";

export const prWords: GithubKindWords = {
  unit: "file",
  target: "pr",
  running: "reading the pull request",
  emptyShort: "no pull request",
  emptyNote: () => "no pull request",
  columns: changesetColumns,
  title: (call) => fieldNamed(call, "title"),
  facts: (call) => {
    const head = humanBranch(fieldNamed(call, "head"));
    const base = humanBranch(fieldNamed(call, "base"));
    return factsShown([
      fact("opened by", humanPerson(fieldNamed(call, "author"))),
      fact("created", humanDated(fieldNamed(call, "created"))),
      fact("merged", humanDated(fieldNamed(call, "merged"))),
      fact("branches", head === "" || base === "" ? "" : `${head} → ${base}`),
      fact("commits", fieldNamed(call, "commits"), { figure: true }),
    ]);
  },
  headerFacts: () => [],
  state: (call) => stateOf(call),
  body: "prose",
};
