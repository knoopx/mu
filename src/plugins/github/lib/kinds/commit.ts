import { humanDated, humanPerson } from "../format";
import { changesetColumns, fact, factsShown, fieldNamed } from "./contract";
import type { GithubKindWords } from "./contract";

export const commitWords: GithubKindWords = {
  unit: "file",
  target: "commit",
  running: "reading the commit",
  emptyShort: "no files changed",
  emptyNote: () => "no files changed",
  columns: changesetColumns,
  title: (call) => fieldNamed(call, "description"),
  facts: (call) =>
    factsShown([
      fact("authored by", humanPerson(fieldNamed(call, "author"))),
      fact("created", humanDated(fieldNamed(call, "date"))),
    ]),

  headerFacts: (call) => {
    const files = fieldNamed(call, "files");
    return files === "" ? [] : [`${files} ${files === "1" ? "file" : "files"}`];
  },
  state: () => null,
  body: "prose",
};
