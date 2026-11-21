import type { FileTreeEntry } from "../components/FileTreeRows";
import type { CommandShape, Lens } from "../lib/lenses/types";
import { partsLine } from "../lib/agent/toolText";
import { commandWordsOf } from "../lib/lenses/command";
import { listRootOf } from "./listing";
import { entryCountsOf, keptEntriesOf, listingCountsOf } from "./entries";

const PATH_PROGRAMS: readonly string[] = [
  "ls",
  "dir",
  "vdir",
  "exa",
  "eza",
  "find",
  "fd",
  "fdfind",
  "locate",
  "git ls-files",
  "git ls-tree",
];

const NAME_PRINTERS: readonly string[] = ["ls", "dir", "vdir", "exa", "eza"];

const SEARCH_PROGRAMS: readonly string[] = [
  "grep",
  "egrep",
  "fgrep",
  "ugrep",
  "rg",
  "ag",
  "ack",
];

const FILES_FLAG = /^-[A-Za-z]*l[A-Za-z]*$/;
const FILES_LONG = "--files-with-matches";

const NOT_A_PATH = /[\t|<>=*?'"{}()[\];&$`]|\d+:/;

const EXTENSION = /\.[A-Za-z0-9]{1,6}$/;

function groupOf(line: string): string | null {
  const bare = line.trim();
  if (!bare.endsWith(":") || !/^[^\s:][^:\n]*:$/.test(bare)) return null;
  const dir = bare.slice(0, -1).trim();
  return dir === "" ? null : dir;
}

interface Entry {
  name: string;
  directory: boolean;
}

function entryOf(line: string, bare: boolean): Entry | null {
  const name = line.trim();
  if (name === "" || NOT_A_PATH.test(name)) return null;

  if (/^total \d+$/.test(name)) return null;

  if (/^\d+[ \t]/.test(name)) return null;
  if (name.endsWith(":")) return null;
  const directory = name.endsWith("/");
  if (!bare && !(directory || name.includes("/") || EXTENSION.test(name)))
    return null;
  return { name, directory };
}

function printedBy(shape: CommandShape): "list" | "search" | null {
  const words = commandWordsOf(shape);
  for (const program of PATH_PROGRAMS) {
    if (words.includes(program)) return "list";
  }
  for (const stage of shape.stages) {
    if (!SEARCH_PROGRAMS.includes(stage.program)) continue;
    if (stage.args.some((arg) => FILES_FLAG.test(arg) || arg === FILES_LONG))
      return "search";
  }
  return null;
}

function nameRootOf(
  shape: CommandShape,
): { dir: string; link: boolean } | null {
  const stages = shape.stages.filter((stage) =>
    NAME_PRINTERS.includes(stage.program),
  );
  if (stages.length !== 1) return null;
  const stage = stages[0];
  if (stage === undefined) return null;
  return listRootOf({ stages: [stage], parsed: shape.parsed });
}

function pathOf(
  entry: Entry,
  group: string,
  shape: CommandShape,
  names: boolean,
): string {
  const name = entry.directory ? entry.name.replace(/\/+$/, "") : entry.name;
  if (entry.directory) return "";
  if (!names) return name;
  if (group !== "") return `${group.replace(/\/+$/, "")}/${name}`;
  const root = nameRootOf(shape);
  if (root === null || !root.link) return "";
  if (root.dir === "") return name;
  return `${root.dir.replace(/\/+$/, "")}/${name}`;
}

const typeOf = (name: string): string =>
  name.endsWith("/")
    ? "dir"
    : EXTENSION.test(name.replace(/\/+$/, ""))
      ? "file"
      : "";

function treeEntryOf(
  entry: Entry,
  group: string,
  shape: CommandShape,
  names: boolean,
): FileTreeEntry {
  return {
    name: entry.directory ? entry.name.replace(/\/+$/, "") : entry.name,
    type: typeOf(entry.name),
    size: "",
    when: "",
    executable: false,
    unreadable: false,
    path: pathOf(entry, group, shape, names),
  };
}

export const pathsLens: Lens = {
  id: "paths",
  name: "path list",

  rank: 80,

  statesAbove: false,

  match(input) {
    const printed = printedBy(input.shape);
    if (printed === null) return 0;
    const names = input.shape.stages.some((stage) =>
      NAME_PRINTERS.includes(stage.program),
    );

    let entries = 0;
    for (const line of input.lines.slice(0, 40)) {
      if (line.trim() === "") continue;
      if (entryOf(line, names) === null && groupOf(line) === null) break;
      entries += 1;
    }

    if (entries < 1) return 0;

    const considered = input.lines
      .slice(0, 40)
      .filter((line) => line.trim() !== "").length;
    const share = entries / Math.max(1, considered);

    const base = names ? 0.72 : 0.78;
    return Math.min(0.95, base + Math.min(0.2, share * 0.2));
  },

  read(input) {
    const names = input.shape.stages.some((stage) =>
      NAME_PRINTERS.includes(stage.program),
    );
    const entries: Entry[] = [];
    const groups: string[] = [];
    let group = "";
    let end = 0;

    while (end < input.lines.length) {
      const line = input.lines[end] ?? "";
      if (line.trim() === "") {
        end += 1;
        continue;
      }
      const head = groupOf(line);
      if (head !== null) {
        group = head;
        end += 1;
        continue;
      }
      const entry = entryOf(line, names);
      if (entry === null) break;
      entries.push(entry);
      groups.push(group);
      end += 1;
    }
    if (entries.length === 0) return null;

    const counts = listingCountsOf(entries);

    return {
      caption: partsLine(...entryCountsOf(counts)),
      blocks: [
        {
          kind: "tree",
          entries: keptEntriesOf(entries).map((entry, index) =>
            treeEntryOf(entry, groups[index] ?? "", input.shape, names),
          ),
          hidden: counts.hidden,
        },
      ],
      consumed: end,
    };
  },
};
