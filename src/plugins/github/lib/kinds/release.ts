import { humanDated, humanPerson } from "../format";
import { cells, fact, factsShown, fieldNamed, stateOf } from "./contract";
import type { GithubKindWords } from "./contract";

const isSingle = (kind: string): boolean => kind === "release";

export const releaseWords: GithubKindWords = {
  unit: "release",
  target: "tag",
  running: "reading the releases",
  emptyShort: "no releases",
  emptyNote: (call) => `${call.repo} publishes no releases`,
  columns: (_call, row) =>
    cells(row, [
      ["name", row.name],
      ["tag", row.detail],
      ["state", row.state],
      ["published", row.figure],
    ]),
  title: (call) =>
    isSingle(call.kind)
      ? fieldNamed(call, "name") || fieldNamed(call, "tag")
      : "",
  facts: (call) =>
    isSingle(call.kind)
      ? factsShown([
          fact("published", humanDated(fieldNamed(call, "published"))),
          fact("author", humanPerson(fieldNamed(call, "author"))),
          fact("assets", fieldNamed(call, "assets"), { figure: true }),
        ])
      : [],

  headerFacts: () => [],
  state: (call) => {
    if (!isSingle(call.kind)) return null;
    const standing = stateOf(call);
    return standing === null || standing.word === "released" ? null : standing;
  },
  body: "prose",
};
