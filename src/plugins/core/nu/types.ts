/**
 * The three states a mu tool row knows: an answer, an answer of nothing, and
 * a call that did not run. `failed` is the word the core preview reads.
 */
export type NuStatus = "ok" | "empty" | "failed";

export interface NuFigure {
  status: NuStatus;
  // What kind of value the snippet answered with: `list`, `record`, `int`,
  // `string`, `nothing`. Kept as a word, not a type, so a refusal can print it.
  kind: string;
  // How many tree-sitter nodes the evaluator walked, against the step cap.
  steps: number;
  // Rows the value carries, and rows this band draws.
  rows: number;
  shown: number;
  // Whether the first column is the row index, the `#` column a table of rows
  // carries beside its data, and whether the header band is drawn over the
  // columns. A list of records wears its index and its header; a record or a
  // bare list stands without either.
  index: boolean;
  header: boolean;
  // The value drawn: a header and the rows under it, empty when the value has no
  // columns and stands as text instead.
  head: string[];
  cells: string[][];
  text: string;
  // The language the page of answer words is written in, when the run can name
  // one: every file it read says the same language, and this app has a grammar
  // for it. Empty is the answer most runs give, and the honest one — the words
  // came from no file this app can name a grammar for.
  source: string;
  // The commands the environment held when the snippet ran. Empty is the honest
  // answer, and it is the one a reader needs: it says the refusal was about a
  // missing command rather than a refused one.
  commands: string[];
  // The words the snippet was asked in, kept so a refusal can be read beside the rule that
  // refused it, and so the band can print what was asked before what came back.
  snippet: string;
  // Why the snippet did not run, when it did not.
  error: string;
}
