// The file commands: a snippet reads a file and writes one.
//
// This is the whole of the machine's file system a snippet can reach, and it is
// reached through one seam — the `FileGate` below. This file names what a file
// command needs (read it, write it, list a folder, ask whether a name is there) and
// nothing about how: `tools/fileGateway.ts` answers those four with the disk the
// app runs on. So the commands half still never touches a folder, a path or the
// host, and the file commands are made built-ins by the same line that makes the
// rest of them built-ins.
//
// The reach is the machine, not one folder: a path with no folder in it is read
// beside the app, and an absolute path is taken as written. That is the person's
// own choice for this environment, and it is why every refusal here names the path
// as the command resolved it — a wrong path has to be visible, not silently made
// relative to somewhere else.
import { NuError, type NuCommand } from "./api";
import { asked, on, one, stated } from "./define";
import { parsedOf, writtenOf } from "./formats";
import { listOf, recordOf, rowsOf, typeOf, type NuValue } from "../lib/values";

/** What one read answered: the words, how big they were, or why not. */
export interface FileRead {
  path: string;
  text: string;
  bytes: number;
  error: string;
}

/** What one write answered: where it landed and how big, or why not. */
export interface FileWrite {
  path: string;
  bytes: number;
  error: string;
}

/** One row of a folder. */
export interface FileEntry {
  name: string;
  type: string;
  bytes: number;
  modified: string;
}

/** What one folder answered: its rows, or why not. */
export interface FileListing {
  path: string;
  entries: FileEntry[];
  error: string;
}

/** The four things a file command asks of the machine it runs on. */
export interface FileGate {
  /** The file's words. `error` set means it was not read, and says why. */
  read(path: string, maxBytes: number): Promise<FileRead>;

  /** Words into a file, its folders made on the way. */
  write(path: string, text: string, append: boolean): Promise<FileWrite>;

  /** The folder's rows. */
  listing(path: string, maxRows: number): FileListing;

  /** Whether a name stands there, as a file or a folder. */
  holds(path: string): boolean;
}

/** The shape a file's name says it is, or `""` when the name says text. */
export function formatOf(path: string): string {
  const name = path.trim().toLowerCase();
  const dot = name.lastIndexOf(".");
  if (dot < 0) return "";
  const tail = name.slice(dot + 1);
  if (tail === "json" || tail === "json5") return "json";
  if (tail === "jsonl" || tail === "ndjson") return "ndjson";
  if (tail === "csv") return "csv";
  if (tail === "tsv") return "tsv";
  return "";
}

/** A file read, and taken as the shape its name says. */
const valueOf = (named: string, text: string, format: string): NuValue => {
  if (format === "") return text;
  try {
    return parsedOf(text, format);
  } catch (cause: unknown) {
    throw new NuError(
      `${JSON.stringify(named)} does not read as ${format} text: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
      `${named} --raw reads it as the words it holds, and ${named} | from ${format === "ndjson" ? "json" : format} says where it breaks`,
    );
  }
};

/**
 * The file commands, made against a gate: the ones this plugin writes, and the
 * only ones that reach the disk.
 */
export const fileCommands = (
  gate: FileGate,
  maxBytes: number,
  maxRows: number,
): NuCommand[] => [
  stated({
    name: "open",
    family: "filesystem",
    summary: "a file, as the shape its name says",
    params: [
      one("filename", "path", true, "the file to read"),
      on("raw", "its words as text, whatever the extension says", "r"),
    ],
    run: async (call) => {
      const named = String(call.at(0, "a file to open"));
      const read = await gate.read(named, maxBytes);
      if (read.error !== "")
        throw new NuError(
          read.error,
          read.error.includes("directory")
            ? `ls ${named} answers the folder's rows`
            : "open names a file the machine holds; an absolute path is taken as written",
        );
      // The words this command answers with are the file it read, as it read
      // them. Say which file that was, so the band can read the page in the
      // colours its name says.
      call.readFrom(read.path);
      if (asked(call, "raw", "r")) return read.text;
      return valueOf(read.path, read.text, formatOf(read.path));
    },
  }),

  stated({
    name: "save",
    family: "filesystem",
    summary: "the value into a file, in the shape its name says",
    params: [
      one("filename", "path", true, "the file to write"),
      on("force", "replace a file that is already there", "f"),
      on("append", "write after what the file already holds", "a"),
      on("raw", "the words as they stand, whatever the extension says", "r"),
    ],
    // Nushell's rule, kept: a file that is already there is not replaced unless the
    // snippet says so. The first write a session makes should not be the one that
    // quietly loses a file.
    run: async (call) => {
      const named = String(call.at(0, "a file to save"));
      const append = asked(call, "append", "a");
      const force = asked(call, "force", "f");
      if (!append && !force && gate.holds(named))
        throw new NuError(
          `${JSON.stringify(named)} is already there, and save does not replace it`,
          "save --force replaces it, or save --append writes after it",
        );

      const raw = asked(call, "raw", "r");
      const carried = call.input;
      // `--raw` says write these words as they stand; without it the value is
      // turned into the file's own shape by its extension.
      const text = raw
        ? (() => {
            if (typeof carried !== "string")
              throw new NuError(
                `save --raw writes text, and the input is ${typeOf(carried)}`,
                "say to text first, or drop --raw and let the extension write the shape",
              );
            return carried;
          })()
        : writtenOf(carried, formatOf(named));

      const made = await gate.write(named, text, append);
      if (made.error !== "")
        throw new NuError(
          `${JSON.stringify(named)} was not written: ${made.error}`,
          "the folders on the way are made for you; a name outside them is taken as written",
        );
      // `save` answers what it wrote rather than nothing, because the value the
      // snippet was carrying is now on disk and the path is the news.
      return recordOf([
        ["path", made.path],
        ["bytes", made.bytes],
        ["appended", append],
      ]);
    },
  }),

  stated({
    name: "ls",
    family: "filesystem",
    summary: "a folder's rows: name, kind, bytes, when it changed",
    params: [
      one("path", "path", false, "the folder to read (default: here)"),
      on("all", "the names that start with a dot as well", "a"),
    ],
    run: (call) => {
      const named =
        call.positional[0] === undefined ? "." : String(call.positional[0]);
      const listed = gate.listing(named, maxRows);
      if (listed.error !== "")
        throw new NuError(listed.error, "ls reads a folder; open reads a file");
      const every = asked(call, "all", "a");
      return listOf(
        listed.entries
          .filter((entry) => every || !entry.name.startsWith("."))
          // By name, in the order their characters fall — the way a folder listing
          // is read. A collation-based name sort hides the dotted names behind the
          // plain ones; the `type` column already says which is which.
          .sort((left, right) =>
            left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
          )
          .map((entry) =>
            recordOf([
              ["name", entry.name],
              ["type", entry.type],
              ["bytes", entry.bytes],
              ["modified", entry.modified],
            ]),
          ),
      );
    },
  }),

  stated({
    name: "path exists",
    family: "path",
    summary: "whether a name stands on the machine",
    params: [one("path", "path", false, "the name to look for")],
    run: (call) => {
      const askeds: NuValue[] =
        call.positional.length > 0
          ? call.positional
          : rowsOf(call.input).length > 0
            ? rowsOf(call.input)
            : [call.input];
      const names = askeds.map((value) => {
        if (typeof value !== "string")
          throw new NuError(
            "path exists reads a name",
            `it was handed ${typeOf(value)}`,
          );
        return value;
      });
      if (call.positional.length <= 1 && names.length === 1)
        return gate.holds(names[0] ?? "");
      return listOf(names.map((name) => gate.holds(name)));
    },
  }),
];
