// The path commands: the ones that read a path as words, not as a file.
//
// `path exists` lives in `files.ts`, beside the other file commands, because it has
// to ask the machine. The ones here answer from the words alone, which is most of
// what a snippet asks of a path: a github tree, a patch header, a tool that answers
// a `path` field and a listing all hand one back, and the question is which folder it
// stands in, what it is called, or what its extension is.
//
// `/` is the separator throughout, which is how this app writes the folder it stands
// in and how every path a command answers is written. There is no `path expand` and
// no `path type`: both answer what is on disk, and that answer belongs behind the
// same gate as `path exists`, not in a stage that cuts words.
import { NuError, type NuCommand } from "./api";
import { one, stated } from "./define";
import {
  fieldOf,
  isList,
  isRecord,
  listOf,
  recordOf,
  rowsOf,
  typeOf,
  type NuValue,
} from "../lib/values";

/** A path as its root and its parts: `/a/b` is `/` with `a` and `b` under it. */
function partsOf(path: string): { root: string; steps: string[] } {
  return {
    root: path.startsWith("/") ? "/" : "",
    steps: path.split("/").filter((step) => step !== "" && step !== "."),
  };
}

/** The parts back as one path. */
const wordsOf = (root: string, steps: readonly string[]): string =>
  root + steps.join("/");

/** One word appended to a path the way Rust's `Path::push` appends it: an
 * absolute word takes the place of the path rather than joining it, and a word
 * like `..` stays the word it is, because the real shell leaves it to stand. */
const appended = (path: string, word: string): string =>
  word.startsWith("/")
    ? word
    : path === "" || path.endsWith("/")
      ? `${path}${word}`
      : `${path}/${word}`;

/** One path at a time: rows of paths answer rows of answers. */
const eachPath = (
  call: Parameters<NuCommand["run"]>[0],
  name: string,
  turn: (path: string) => NuValue,
): NuValue => {
  const rows = rowsOf(call.input);
  if (rows.length === 0)
    throw new NuError(
      `${name} reads a path`,
      "the stage before it answered nothing",
    );
  const made = rows.map((row) => {
    if (typeof row !== "string")
      throw new NuError(
        `${name} reads a path`,
        `row ${String(rows.indexOf(row))} is ${typeOf(row)}: take the column you want first, with get`,
      );
    return turn(row);
  });
  return isList(call.input) ? listOf(made) : (made[0] ?? null);
};

/** The extension of a name: the part after its last point, unless the name starts
 *  with one, which is how a hidden file is spelled and carries no extension. */
function extensionOf(name: string): string {
  const at = name.lastIndexOf(".");
  return at <= 0 ? "" : name.slice(at + 1);
}

/** A path expressed as the way from one path to another, with no disk asked. */
function relativeTo(path: string, base: string, name: string): string {
  const here = partsOf(path);
  const there = partsOf(base);
  if (here.root !== there.root)
    throw new NuError(
      `${name} reads two paths of one kind`,
      `${path} is written from the root and ${base} is not`,
    );
  let shared = 0;
  while (
    shared < here.steps.length &&
    shared < there.steps.length &&
    here.steps[shared] === there.steps[shared]
  )
    shared += 1;
  const up = there.steps.length - shared;
  const down = here.steps.slice(shared);
  // A path that stands under the base answers its own parts. The root belongs to
  // where the two stand, not to the way from one to the other, so it is not
  // written in front of the answer.
  if (up === 0) return down.length === 0 ? "." : down.join("/");
  const steps = [...Array.from({ length: up }, () => ".."), ...down];
  return steps.length === 0 ? "." : steps.join("/");
}

export const PATH_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "path basename",
    family: "path",
    summary: "the last part of a path",
    run: (call) =>
      eachPath(call, "path basename", (path) => {
        const parts = partsOf(path);
        if (parts.steps.length === 0) return parts.root === "/" ? "/" : path;
        return parts.steps[parts.steps.length - 1];
      }),
  }),
  stated({
    name: "path dirname",
    family: "path",
    summary: "the folder a path stands in",
    // A name with no folder in it answers the empty string, which is what Nushell
    // answers: there is no folder to name, and `.` would be a guess.
    run: (call) =>
      eachPath(call, "path dirname", (path) => {
        const parts = partsOf(path);
        return wordsOf(parts.root, parts.steps.slice(0, -1));
      }),
  }),
  stated({
    name: "path split",
    family: "path",
    summary: "a path as the parts between its separators",
    // The root is a part of its own, as Nushell writes it, so a path that starts at
    // the root still says so once it has been taken apart.
    run: (call) =>
      eachPath(call, "path split", (path) => {
        const parts = partsOf(path);
        return listOf(
          parts.root === "" ? parts.steps : [parts.root, ...parts.steps],
        );
      }),
  }),
  stated({
    name: "path parse",
    family: "path",
    summary: "a path as its folder, its name and its extension",
    params: [
      {
        name: "extension",
        type: "string",
        required: false,
        description: "read this as the extension, whatever the name says",
        short: "e",
      },
    ],
    run: (call) =>
      eachPath(call, "path parse", (path) => {
        const parts = partsOf(path);
        const leaf = parts.steps[parts.steps.length - 1] ?? "";
        const forced = call.flag("extension");
        const extension =
          typeof forced === "string" ? forced : extensionOf(leaf);
        const stem =
          extension === "" || !leaf.endsWith(`.${extension}`)
            ? leaf
            : leaf.slice(0, -(extension.length + 1));
        return recordOf([
          ["parent", wordsOf(parts.root, parts.steps.slice(0, -1))],
          ["stem", stem],
          ["extension", extension],
        ]);
      }),
  }),

  stated({
    name: "path join",
    family: "path",
    summary: "the parts of a path, back into one path",
    // The parts arrive as rows, which is what `path split` answers and what a filter
    // has usually walked between them, or as the record `path parse` answered. The
    // words written after the command are appended to whatever the input answered:
    // Nushell states `path join` as taking its input as the path and its rest as
    // paths to append to it. Reading only the input made `"/a" | path join "b"`
    // answer `/a` and drop the word.
    run: (call) => {
      const append = call.positional.map((word) => {
        if (typeof word !== "string")
          throw new NuError(
            "path join appends words",
            `the word after it is ${typeOf(word)}`,
          );
        return word;
      });
      if (isRecord(call.input)) {
        const stem = fieldOf(call.input, "stem");
        if (typeof stem !== "string")
          throw new NuError(
            "path join reads a record with a stem in it",
            `the columns it does have: ${call.input.entries
              .map(([key]) => key)
              .join(", ")}`,
          );
        const extension = fieldOf(call.input, "extension");
        const parent = fieldOf(call.input, "parent");
        const leaf =
          typeof extension === "string" && extension !== ""
            ? `${stem}.${extension}`
            : stem;
        // The parent arrives as a path of its own, not as a root: it is taken
        // apart before the leaf is written behind it, or `/home/viking` and
        // `spam.txt` come out with nothing between them.
        const place = partsOf(typeof parent === "string" ? parent : "");
        return append.reduce(
          appended,
          wordsOf(place.root, [...place.steps, leaf]),
        );
      }
      const rows = rowsOf(call.input);
      if (rows.length === 0)
        throw new NuError(
          "path join has no parts to join",
          "the stage before it answered nothing: a list of parts, or the record path parse answers",
        );
      const parts = rows.map((row, index) => {
        if (typeof row !== "string")
          throw new NuError(
            "path join reads the parts as words",
            `row ${String(index)} is ${typeOf(row)}`,
          );
        return row;
      });
      return append.reduce(
        appended,
        wordsOf(
          parts[0] === "/" ? "/" : "",
          parts.filter((part) => part !== "" && part !== "/"),
        ),
      );
    },
  }),
  stated({
    name: "path relative-to",
    family: "path",
    summary: "a path written from another path",
    params: [one("base", "path", true, "the path to write the answer from")],
    run: (call) => {
      const base = String(call.at(0, "a path to write from"));
      return eachPath(call, "path relative-to", (path) =>
        relativeTo(path, base, "path relative-to"),
      );
    },
  }),
];
