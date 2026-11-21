import type { FileTreeEntry } from "../components/FileTreeRows";
import type { CommandShape, Lens } from "../lib/lenses/types";
import { partsLine } from "../lib/agent/toolText";
import {
  isGlob,
  numOf,
  sizeOf,
  sizeToBytesOf,
  tokensOf,
} from "../lib/lenses/text";
import {
  commandWordsOf,
  operandsOf,
  type FlagShape,
} from "../lib/lenses/command";
import { entryCountsOf, keptEntriesOf, listingCountsOf } from "./entries";

const BLOCK_TOTAL = /^total \d+$/;

const MODE = /^[-dlcbpsStT][rwxSstT-]{9}[ +.]?$/;

const DATE = /^\w{3}[ \t]+\d{1,2}[ \t]+(?:\d{1,2}:\d{2}|\d{4})$/;

const SIZE_COLUMN = /^[0-9][0-9.,]*[KMGTP]?i?B?$/i;

interface Entry {
  name: string;
  mode: string;
  size: string;
  bytes: number;
  directory: boolean;
  when: string;
}

function entryOf(line: string): Entry | null {
  const words = tokensOf(line);
  if (words.length < 8) return null;
  const mode = words[0] ?? "";
  if (!MODE.test(mode)) return null;
  const links = words[1] ?? "";
  if (!/^\d+$/.test(links)) return null;
  const size = words[4] ?? "";
  if (!/^\d+$/.test(size)) return null;
  const when = `${words[5] ?? ""} ${words[6] ?? ""} ${words[7] ?? ""}`;
  if (!DATE.test(when.trim())) return null;
  const name = words.slice(8).join(" ");
  if (name === "") return null;
  const bytes = numOf(size);
  return {
    name,
    mode,
    size,
    bytes: bytes === null ? 0 : bytes,
    directory: mode.startsWith("d"),
    when: when.replace(/\s+/g, " ").trim(),
  };
}

function duEntryOf(line: string): Entry | null {
  const cut = line.indexOf("\t");
  if (cut <= 0) return null;
  const size = line.slice(0, cut).trim();
  const path = line.slice(cut + 1).trim();
  if (!SIZE_COLUMN.test(size) || path === "") return null;
  const bytes = sizeToBytesOf(size);
  return {
    name: path,
    mode: "",
    size,
    bytes: bytes === null ? 0 : bytes,
    directory: path.endsWith("/"),
    when: "",
  };
}

const entryOfLine = (line: string): Entry | null =>
  entryOf(line) ?? duEntryOf(line);

const TYPE_OF_MODE: Readonly<Record<string, string>> = {
  "-": "file",
  d: "dir",
  l: "symlink",
  c: "device",
  b: "device",
  s: "socket",
  p: "fifo",
};

function permsOf(mode: string): {
  executable: boolean;
  unreadable: boolean;
} {
  if (!mode.startsWith("-")) return { executable: false, unreadable: false };
  const bits = mode.slice(1, 10);
  const runs = /[xs]/.test(
    `${bits.slice(2, 3)}${bits.slice(5, 6)}${bits.slice(8, 9)}`,
  );
  return { executable: runs, unreadable: !bits.includes("r") };
}

const typeOf = (entry: Entry): string =>
  entry.mode === ""
    ? entry.directory
      ? "dir"
      : ""
    : (TYPE_OF_MODE[entry.mode.slice(0, 1)] ?? "");

function treeEntryOf(entry: Entry, root: ListRoot): FileTreeEntry {
  const sizeless = entry.mode !== "" && !entry.mode.startsWith("-");
  return {
    name: entry.name,
    type: typeOf(entry),
    size: sizeless ? "" : sizeOf(entry.bytes),
    when: entry.when,
    ...permsOf(entry.mode),
    path: entryPathOf(entry, root),
  };
}

const LISTING_PROGRAMS: readonly string[] = [
  "ls",
  "du",
  "dir",
  "exa",
  "eza",
  "tree",
];

const FLAGS: FlagShape = {
  value: new Set([
    "-I",
    "--ignore",
    "-w",
    "--width",
    "-T",
    "--tabsize",
    "-b",
    "--block-size",
    "-S",
    "--sort",
    "--color",
    "--format",
    "--quoting-style",
  ]),

  joined:
    /^-(?:[IwTSb]|-(?:ignore|width|tabsize|block-size|sort|color|format|quoting-style))[=-]/,
};

export interface ListRoot {
  dir: string;

  link: boolean;
}

export function listRootOf(shape: CommandShape): ListRoot {
  for (const stage of shape.stages) {
    if (
      !LISTING_PROGRAMS.some(
        (name) => stage.program === name || stage.sub === name,
      )
    )
      continue;

    const words = operandsOf(stage, FLAGS);

    if (words.some(isGlob)) return { dir: "", link: false };

    const named = words.filter((word) => word !== "." && word !== "./");
    if (named.length > 1) return { dir: "", link: false };
    return { dir: named[0] ?? "", link: true };
  }

  return { dir: "", link: true };
}

function entryPathOf(entry: Entry, root: ListRoot): string {
  if (entry.directory || !root.link) return "";
  const name = entry.name.split(" -> ")[0] ?? "";
  if (entry.mode === "") return name;
  if (root.dir === "") return name;
  return `${root.dir.replace(/\/+$/, "")}/${name}`;
}

export const listingLens: Lens = {
  id: "listing",
  name: "listing",

  rank: 70,

  match(input) {
    const total = BLOCK_TOTAL.test(input.lines[0]?.trim() ?? "");
    let entries = 0;
    for (const line of input.lines.slice(0, 24)) {
      if (line.trim() === "" || BLOCK_TOTAL.test(line.trim())) continue;
      if (entryOfLine(line) === null) break;
      entries += 1;
    }
    if (entries < 1) return 0;
    const considered = input.lines.filter((line) => line.trim() !== "");
    const share = entries / Math.max(1, Math.min(24, considered.length));
    const named = commandWordsOf(input.shape).some((word) =>
      LISTING_PROGRAMS.includes(word),
    );

    const signature = total ? 0.15 : 0;
    return Math.min(0.95, 0.35 + share * 0.25 + signature + (named ? 0.2 : 0));
  },

  read(input) {
    const entries: Entry[] = [];
    const root = listRootOf(input.shape);
    let end = 0;

    if (BLOCK_TOTAL.test((input.lines[0] ?? "").trim())) end = 1;
    while (end < input.lines.length) {
      const line = input.lines[end] ?? "";
      if (line.trim() === "") {
        end += 1;
        continue;
      }
      const entry = entryOfLine(line);
      if (entry === null) break;
      entries.push(entry);
      end += 1;
    }
    if (entries.length === 0) return null;

    const bytes = entries
      .filter((entry) => entry.mode === "" || entry.mode.startsWith("-"))
      .reduce((sum, entry) => sum + entry.bytes, 0);
    const counts = listingCountsOf(entries);

    return {
      caption: partsLine(
        ...entryCountsOf(counts),
        bytes === 0 ? "" : sizeOf(bytes),
      ),
      blocks: [
        {
          kind: "tree",
          entries: keptEntriesOf(entries).map((entry) =>
            treeEntryOf(entry, root),
          ),
          hidden: counts.hidden,
        },
      ],
      consumed: end,
    };
  },
};
