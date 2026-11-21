import { headerLineOf } from "../lib/agent/toolPreview";
import { counted, countedAs } from "../lib/agent/toolText";
import type { FileTreeEntry } from "../components/FileTreeRows";
import type { CallRule, CallShape } from "../lib/lenses/types";
import { argTextOf } from "../lib/lenses/call";
import {
  allOf,
  answeredAPicture,
  anyOf,
  toolNamed,
  unless,
} from "../lib/lenses/match";
import { linesOf } from "../lib/lenses/text";
import { keptEntriesOf, listingCountsOf } from "./entries";
import { cutNotesOf } from "./notices";
import { nothingToRead, stoppedReadingOf } from "./stopped";
import { answerRootOf, rootedPathOf, type AnswerRoot } from "./roots";

const EMPTY_DIR = /^\(empty directory\)$/;

const NO_FILES = /^No files found\b/;

const NOTICE = /^\[.+\]$/;

interface Entry {
  name: string;

  directory: boolean;
}

function entriesOf(call: CallShape): Entry[] {
  const entries: Entry[] = [];
  for (const line of linesOf(call.output)) {
    const name = line.trim();
    if (name === "" || NOTICE.test(name)) continue;
    entries.push({ name, directory: name.endsWith("/") });
  }
  return entries;
}

const patternOf = (call: CallShape): string =>
  argTextOf(call, "pattern").trim();

const whereOf = (call: CallShape, root: AnswerRoot): string =>
  !searched(call) || root.scope === "(cwd)" ? "" : `in ${root.scope}`;

const searched = (call: CallShape): boolean => call.tool === "find";

function scopeOf(call: CallShape, root: AnswerRoot): string {
  const pattern = patternOf(call);
  return searched(call) && pattern !== "" ? pattern : root.scope;
}

const nothingOf = (call: CallShape): string => {
  const answer = call.output.trim();
  if (EMPTY_DIR.test(answer)) return "empty";
  if (NO_FILES.test(answer)) return "no matches";
  return "";
};

function entryOf(entry: Entry, root: AnswerRoot): FileTreeEntry {
  return {
    name: entry.directory ? entry.name.replace(/\/+$/, "") : entry.name,
    type: entry.directory ? "dir" : "file",
    size: "",
    when: "",
    executable: false,
    unreadable: false,
    path: entry.directory ? "" : rootedPathOf(root, entry.name),
  };
}

function figuresOf(
  call: CallShape,
  entries: readonly Entry[],
  root: AnswerRoot,
): string[] {
  const counts = listingCountsOf(entries);
  return [
    whereOf(call, root),
    searched(call)
      ? counted(counts.total, "file")
      : countedAs(counts.total, "entry", "entries"),
    counts.dirs === 0 ? "" : counted(counts.dirs, "dir"),
    ...cutNotesOf(call.details),
  ];
}

export const listingRule: CallRule = {
  id: "path-list",
  name: "file list",

  tools: ["ls", "find"],

  match: allOf(
    anyOf(toolNamed("ls"), toolNamed("find")),
    unless(answeredAPicture),
  ),

  read(call) {
    if (call.phase !== "done") return nothingToRead();
    if (call.status !== "ok") return stoppedReadingOf(call);
    if (nothingOf(call) !== "") return nothingToRead();

    const entries = entriesOf(call);
    if (entries.length === 0) return null;

    const root = answerRootOf(call);
    const counts = listingCountsOf(entries);
    return {
      statement: "",
      blocks: [
        {
          kind: "tree",
          entries: keptEntriesOf(entries).map((entry) => entryOf(entry, root)),
          hidden: counts.hidden,
        },
      ],
    };
  },

  preview(call) {
    const root = answerRootOf(call);
    const scope = scopeOf(call, root);

    if (call.phase !== "done")
      return headerLineOf(scope, [whereOf(call, root)]);
    if (call.status !== "ok")
      return headerLineOf(scope, [whereOf(call, root), "failed"]);

    const nothing = nothingOf(call);
    if (nothing !== "")
      return headerLineOf(scope, [whereOf(call, root), nothing]);

    const entries = entriesOf(call);
    if (entries.length === 0) return null;
    return headerLineOf(scope, figuresOf(call, entries, root));
  },
};
