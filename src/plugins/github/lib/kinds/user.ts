import { humanCount } from "../format";
import { fact, factsShown, fieldNamed, recordColumns } from "./contract";
import type { GithubKindWords } from "./contract";

export const userWords: GithubKindWords = {
  unit: "result",
  target: "login",
  running: "reading the profile",
  emptyShort: "no profile",
  emptyNote: () => "no profile",
  columns: recordColumns,
  title: (call) => fieldNamed(call, "name") || fieldNamed(call, "login"),

  facts: (call) =>
    factsShown([
      fact(
        "account",
        fieldNamed(call, "type").toLowerCase() === "user"
          ? ""
          : fieldNamed(call, "type").toLowerCase(),
      ),
      fact("company", fieldNamed(call, "company")),
      fact("location", fieldNamed(call, "location")),
      fact("repositories", humanCount(fieldNamed(call, "repos")), {
        figure: true,
      }),
      fact("followers", humanCount(fieldNamed(call, "followers")), {
        figure: true,
      }),
      fact("following", humanCount(fieldNamed(call, "following")), {
        figure: true,
      }),
    ]),
  headerFacts: () => [],
  state: () => null,
  body: "prose",
};
