import { fieldNamed, recordColumns } from "./contract";
import { fileLengthWord } from "../format";
import type { GithubKindWords } from "./contract";

export const fileWords: GithubKindWords = {
  unit: "result",
  target: "",
  running: "reading the file",
  emptyShort: "empty file",
  emptyNote: (call) => `${call.path} is an empty file`,
  columns: recordColumns,
  title: () => "",

  facts: () => [],
  headerFacts: (call) => [
    fileLengthWord(call.body, fieldNamed(call, "lines")),
    fieldNamed(call, "size"),
  ],
  state: () => null,
  body: "code",
};
