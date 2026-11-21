import { humanCount, humanDated } from "../format";
import {
  fact,
  factsShown,
  fieldNamed,
  recordColumns,
  stateOf,
} from "./contract";
import type { GithubKindWords } from "./contract";

export const repoWords: GithubKindWords = {
  unit: "result",
  target: "",
  running: "reading the repository",
  emptyShort: "no repository",
  emptyNote: () => "no repository",
  columns: recordColumns,
  title: () => "",

  facts: (call) =>
    factsShown([
      fact("language", fieldNamed(call, "language")),
      fact("stars", humanCount(fieldNamed(call, "stars")), { figure: true }),
      fact("forks", humanCount(fieldNamed(call, "forks")), { figure: true }),
      fact("open issues", humanCount(fieldNamed(call, "open issues")), {
        figure: true,
      }),
      fact("last push", humanDated(fieldNamed(call, "pushed"))),
    ]),

  headerFacts: (call) => {
    const standing = stateOf(call);
    return standing === null || standing.tone === "plain"
      ? []
      : [standing.word];
  },
  state: (call) => stateOf(call),
  body: "prose",
};
