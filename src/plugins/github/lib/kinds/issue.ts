import { humanDate, humanDated, humanPerson } from "../format";
import { cells, fact, factsShown, fieldNamed, stateOf } from "./contract";
import type { GithubKindWords } from "./contract";

export const issueWords: GithubKindWords = {
  unit: "comment",
  target: "issue",
  running: "reading the issue",
  emptyShort: "no comments",
  emptyNote: () => "no comments",
  columns: (_call, row) =>
    cells(row, [
      ["author", row.name],
      ["wrote", row.detail],
      ["at", row.figure],
    ]),
  title: (call) => fieldNamed(call, "title"),
  facts: (call) =>
    factsShown([
      fact("opened by", humanPerson(fieldNamed(call, "author"))),
      fact("created", humanDated(fieldNamed(call, "created"))),
      fact("labels", fieldNamed(call, "labels")),
      fact("replies", fieldNamed(call, "comments"), { figure: true }),
      fact("closed", humanDate(fieldNamed(call, "closed"))),
    ]),
  headerFacts: () => [],
  state: (call) => stateOf(call),
  body: "prose",
};
