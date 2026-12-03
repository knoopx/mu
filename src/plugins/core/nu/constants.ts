import type { IconName } from "adwaita-gpuix";

export const NU_LABEL = "Nushell";
export const NU_ICON: IconName = "terminal";
export const NU_TOOL = "nu";
/** The one parameter the callable takes, spelled once: the band reads the same
 * words off the call the tool runs, so the input card stands before the run has
 * anything to answer with. */
export const NU_SNIPPET_KEY = "snippet";

/** What a nu band says about a snippet that never ran. The header line states
 * this much; the reason the run gives for itself stands on a card of its own
 * under the snippet, so the two never say the same words. */
export const NU_REFUSAL_NOTE = "the snippet did not run";
// The language the words of a snippet are written in. Never a guess: the one
// callable this app declares takes a Nushell pipeline, and the grammar the
// interpreter reads that pipeline with is the one the painter colours it with.
export const NU_SNIPPET_LANGUAGE = "nu";

// Nushell converts a value out into a shape — `to json`, `to csv`, `to md`. This
// environment does not: an answer comes back as rows and cells, and the only
// conversion it holds reads a shape in (`from json`, `from csv`). The names are
// stated so a snippet that reaches for one is refused under both of its words.
export const OUT_CONVERSION_NAMES: readonly string[] = [
  "to json",
  "to csv",
  "to tsv",
  "to md",
  "to html",
  "to xml",
  "to yaml",
  "to toml",
  "to nuon",
  "to text",
];

// A snippet is a program, not a document. Reading a whole file is a tool call,
// so the snippet that shapes it stays short.
export const MAX_SNIPPET_CHARS = 4000;

// How much of a file a snippet may open. A snippet reads a file whole and then
// shapes it, so the bound is on the read, not on the answer: past this the snippet
// is the wrong tool for the file, and the panel that draws one is the right one.
export const MAX_OPEN_BYTES = 512 * 1024;

// A path a snippet names is a line of the snippet, not a document.
export const MAX_PATH_CHARS = 240;

// The rows one folder answers. `ls` is a folder read, and 2 000 names is more than
// any band or answer carries; the names past the cap are not lost, they are past it.
export const MAX_LIST_ROWS = 2_000;

// The interpreter is single-threaded and synchronous over the wasm parse, so a
// runaway `each` or `generate` would hold the thread the app runs on.
export const MAX_STEPS = 20_000;
export const MAX_ITEMS = 2_000;
export const MAX_ANSWER_CHARS = 6_000;

// What one band of the transcript draws of a value. The answer text carries the
// whole thing; the grid carries what a person can read without scrolling.
export const NU_ROWS_DRAWN = 40;
export const NU_CELL_CHARS = 80;

// How much of a whole text answer the band draws. The model reads the answer
// whole; the band shows what one band can hold.
export const NU_TEXT_CHARS = 4_000;

// The two cards a running snippet stands: the words it was asked in, and the
// stages it reached. Both are capped the way the codemode band caps its script
// and its call lines, so a long pipeline costs the log a band, not a page.
export const NU_SNIPPET_LINES = 12;
export const NU_STAGES_DRAWN = 8;

// What a caret call may start. The program runs on its own terms in the folder mu
// runs in, so the bounds are on the time it takes and the words it writes back:
// past MAX_PROGRAM_OUTPUT_CHARS the snippet is holding the wrong tool for that
// output, the same way a file past MAX_OPEN_BYTES is the wrong thing to `open`.
export const PROGRAM_TIMEOUT_MS = 120_000;
export const MAX_PROGRAM_OUTPUT_CHARS = 100_000;
export const MAX_PROGRAM_ERROR_CHARS = 4_000;
export const MAX_PROGRAM_ARGS = 64;
