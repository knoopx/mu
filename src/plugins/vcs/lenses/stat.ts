import type { CommandShape, Lens } from "../../core/lib/lenses/types";
import type { ChangedFile, LensBlock } from "../../core/lib/lenses/types";
import { counted, countedAs, partsLine } from "../../core/lib/agent/toolText";
import { MAX_LENS_ROWS } from "../../core/lib/lenses/budgets";
import { commandWordsOf } from "../../core/lib/lenses/command";

const STAT_LINE =
  /^(?:(?<mark>[ADMRCTU?!])[ \t]+)?(?<path>.*\S)[ \t]*\|[ \t]*(?:(?<count>\d+)[ \t]*(?<bars>[+~\-* ]*)|(?<odd>\(binary\)[^\t]*|Bin\s[^\t]*))[ \t]*$/;

const NUMSTAT_LINE =
  /^(?<added>\d+|-)[ \t]+(?<removed>\d+|-)[ \t]+(?<path>.*\S)(?:[ \t]+=>[ \t]+.*\S)?$/;

const SUMMARY =
  /^\s*(?<files>\d+)\s+files?\s+changed(?:,\s*(?<added>\d+)\s+insertions?\(\+\))?(?:,\s*(?<removed>\d+)\s+deletions?\(-\))?/;

const STAT_COMMANDS: readonly string[] = [
  "git diff",
  "git show",
  "git log",
  "jj diff",
  "jj show",
  "jj log",
  "prettier",
  "diff",
];

const askedForAStat = (shape: CommandShape): boolean =>
  commandWordsOf(shape).some((word) => STAT_COMMANDS.includes(word));

interface Changed {
  path: string;
  status: string;
  binary: boolean;

  insertions: number | null;
  deletions: number | null;

  changed: number;

  additions: number;
  removals: number;
}

const numberOrNull = (text: string | undefined): number | null => {
  if (text === undefined || text === "" || text === "-") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
};

const glyphsOf = (bar: string): { additions: number; removals: number } => ({
  additions: (bar.match(/\+/g) ?? []).length,
  removals: (bar.match(/-/g) ?? []).length,
});

function exactOf(line: string): Changed | null {
  const found = NUMSTAT_LINE.exec(line);
  const added = numberOrNull(found?.groups?.["added"]);
  const removed = numberOrNull(found?.groups?.["removed"]);
  const path = (found?.groups?.["path"] ?? "").trim();
  if (added === null || removed === null || path === "") return null;
  return {
    path,
    status: "",
    binary: false,
    insertions: added,
    deletions: removed,
    changed: added + removed,
    additions: 0,
    removals: 0,
  };
}

function looseOf(line: string): Changed | null {
  const found = STAT_LINE.exec(line);
  if (found === null) return null;
  const path = (found.groups?.["path"] ?? "").trim();
  if (path === "" || path === "-" || path.startsWith("|")) return null;

  const odd = found.groups?.["odd"] ?? "";
  const bars = found.groups?.["bars"] ?? "";
  const count = numberOrNull(found.groups?.["count"]);

  if (odd === "" && bars === "" && count !== 0) return null;

  return {
    path,
    status: (found.groups?.["mark"] ?? "").trim(),
    binary: odd !== "",
    insertions: null,
    deletions: null,
    changed: count ?? 0,
    ...glyphsOf(bars),
  };
}

function summaryOf(lines: readonly string[]): {
  files: number;
  added: number | null;
  removed: number | null;
  consumed: number;
} | null {
  for (let index = 0; index < lines.length; index += 1) {
    const found = SUMMARY.exec(lines[index] ?? "");
    if (found === null) continue;
    return {
      files: numberOrNull(found.groups?.["files"]) ?? 0,
      added: numberOrNull(found.groups?.["added"]),
      removed: numberOrNull(found.groups?.["removed"]),
      consumed: index + 1,
    };
  }
  return null;
}

function changedFileOf(file: Changed): ChangedFile {
  const exact = file.insertions !== null && file.deletions !== null;
  if (exact) {
    return {
      path: file.path,
      status: file.status,
      insertions: file.insertions ?? 0,
      deletions: file.deletions ?? 0,
    };
  }

  if (file.binary)
    return {
      path: file.path,
      status: file.status,
      insertions: 0,
      deletions: 0,
    };
  return {
    path: file.path,
    status: file.status,
    insertions: 0,
    deletions: 0,
    stat: {
      changed: file.changed,
      additions: file.additions,
      deletions: file.removals,
    },
  };
}

const binaryOf = (files: readonly Changed[]): string => {
  const binary = files.filter((file) => file.binary).length;
  return binary === 0 ? "" : countedAs(binary, "binary", "binary");
};

const filesLine = (files: readonly Changed[]): string => {
  const exact = files.every((file) => file.insertions !== null);
  const added = files.reduce((sum, file) => sum + (file.insertions ?? 0), 0);
  const removed = files.reduce((sum, file) => sum + (file.deletions ?? 0), 0);
  return partsLine(
    counted(files.length, "file"),
    binaryOf(files),
    !exact || added === 0 ? "" : `+${String(added)}`,
    !exact || removed === 0 ? "" : `\u2212${String(removed)}`,
  );
};

export const statLens: Lens = {
  id: "stat",
  name: "diff stat",

  rank: 30,

  match(input) {
    let counted = 0;
    for (const line of input.lines.slice(0, 40)) {
      if (line.trim() === "") continue;
      if (exactOf(line) === null && looseOf(line) === null) break;
      counted += 1;
    }
    const summary = summaryOf(input.lines.slice(0, counted + 3));

    if (counted < 1) return 0;
    if (counted < 2 && summary === null) return 0;

    const considered = input.lines
      .slice(0, 40)
      .filter((line) => line.trim() !== "").length;
    const share = counted / Math.max(1, considered);
    const base = summary === null ? 0.62 : 0.75;
    return Math.min(
      0.95,
      base +
        Math.min(0.15, share * 0.15) +
        (askedForAStat(input.shape) ? 0.1 : 0),
    );
  },

  read(input) {
    const files: Changed[] = [];
    let end = 0;

    while (end < input.lines.length) {
      const line = input.lines[end] ?? "";
      if (line.trim() === "") {
        end += 1;
        continue;
      }
      const exact = exactOf(line);
      if (exact !== null) {
        files.push(exact);
        end += 1;
        continue;
      }
      const loose = looseOf(line);
      if (loose === null) break;
      files.push(loose);
      end += 1;
    }
    if (files.length === 0) return null;

    const summary = summaryOf(input.lines.slice(end, end + 3));
    if (summary !== null) end += summary.consumed;

    const hidden = Math.max(0, files.length - MAX_LENS_ROWS);
    const blocks: LensBlock[] = [
      {
        kind: "changes",
        files: files.slice(0, MAX_LENS_ROWS).map(changedFileOf),
        hidden,
      },
    ];

    return {
      caption: partsLine(
        summary === null
          ? filesLine(files)
          : partsLine(
              counted(summary.files, "file"),
              binaryOf(files),
              summary.added === null ? "" : `+${String(summary.added)}`,
              summary.removed === null
                ? ""
                : `\u2212${String(summary.removed)}`,
            ),
      ),
      blocks,
      consumed: end,
    };
  },
};
