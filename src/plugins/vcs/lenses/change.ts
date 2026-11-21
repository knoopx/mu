import type { Lens, LensInput } from "../../core/lib/lenses/types";
import { counted, countedAs, partsLine } from "../../core/lib/agent/toolText";

const FILE_HEAD =
  /^(?<verb>Added|Modified|Removed|Changed|Copied|Renamed) (?:empty )?(?:regular|executable|symlink) file (?<paths>.+):$/;

/** A file jj moved names itself twice: where it stands, and the pair it moved across. */
const MOVED = /^(?<fresh>\S.*) \((?<from>\S.*) => (?<to>\S.*)\)$/;

/**
 * jj elides a run of unchanged lines with `...` in the number columns, and
 * after the dots it prints the heading or definition the run sits under, so the
 * reader knows where the hunk below stands in the file.
 */
const ELISION = /^[ \t]*\.\.\.[ \t]*(?<text>[^\t ].*)?$/;

/** A file whose content jj will not print: the two words are its whole body. */
const BINARY = /^[ \t]*\(binary\)[ \t]*$/;

interface Side {
  old: string;
  new: string;
  text: string;
}

/**
 * The two line numbers a jj line stands in, and the text after them.
 *
 * jj prints the old number, the new number, then `:`, then the line. A side the
 * line does not have leaves its field blank, and each field is as wide as the
 * largest number the hunk prints on that side, so the numbers cannot be cut at
 * a fixed column: they are read as the two numbers standing before the colon.
 */
function sideOf(line: string): Side | null {
  for (let at = line.indexOf(":"); at >= 0; at = line.indexOf(":", at + 1)) {
    const prefix = line.slice(0, at);
    if (!/^[\d \t]+$/.test(prefix)) continue;

    const after = line.slice(at + 1);
    if (after !== "" && !after.startsWith(" ") && !after.startsWith("\t"))
      continue;

    const numbers = prefix.trim() === "" ? [] : prefix.trim().split(/[ \t]+/);
    const onTheRight = /[\d]$/.test(prefix);

    if (numbers.length === 0) return { old: "", new: "", text: textOf(after) };
    if (numbers.length === 1)
      return onTheRight
        ? { old: "", new: numbers[0] ?? "", text: textOf(after) }
        : { old: numbers[0] ?? "", new: "", text: textOf(after) };
    return {
      old: numbers[0] ?? "",
      new: numbers[1] ?? "",
      text: textOf(after),
    };
  }
  return null;
}

const textOf = (after: string): string =>
  after.startsWith(" ") || after.startsWith("\t") ? after.slice(1) : after;

interface Hunk {
  lines: string[];
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
}

interface FileChange {
  verb: string;
  path: string;

  /** the name the file had before jj moved it, "" when it never moved */
  from: string;

  binary: boolean;

  hunks: Hunk[];
}

function headOf(line: string): FileChange | null {
  const head = FILE_HEAD.exec(line.trim());
  if (head === null) return null;

  const paths = (head.groups?.["paths"] ?? "").trim();
  const moved = MOVED.exec(paths);
  const stayed = moved === null ? paths : (moved.groups?.["to"] ?? paths);

  return {
    verb: head.groups?.["verb"] ?? "",
    path: stayed.trim(),
    from: (moved?.groups?.["from"] ?? "").trim(),
    binary: false,
    hunks: [],
  };
}

function changesOf(
  lines: readonly string[],
): { changes: FileChange[]; consumed: number } | null {
  const changes: FileChange[] = [];
  let index = 0;
  let current: FileChange | null = null;
  let hunk: Hunk | null = null;

  const closeHunk = (): void => {
    if (current !== null && hunk !== null && hunk.lines.length > 0)
      current.hunks.push(hunk);
    hunk = null;
  };

  while (index < lines.length) {
    const line = lines[index] ?? "";
    const head = headOf(line);

    if (head !== null) {
      closeHunk();
      current = head;
      changes.push(current);
      index += 1;
      continue;
    }

    if (current === null) break;
    if (line.trim() === "") {
      index += 1;
      continue;
    }
    if (ELISION.test(line)) {
      closeHunk();
      index += 1;
      continue;
    }
    if (BINARY.test(line)) {
      closeHunk();
      current.binary = true;
      index += 1;
      continue;
    }

    const side = sideOf(line);
    if (side === null) break;

    if (hunk === null)
      hunk = {
        lines: [],
        oldStart: 0,
        oldCount: 0,
        newStart: 0,
        newCount: 0,
      };

    const old = Number(side.old);
    const fresh = Number(side.new);
    if (side.old !== "" && side.new !== "") {
      hunk.lines.push(` ${side.text}`);
      if (hunk.oldStart === 0) hunk.oldStart = old;
      if (hunk.newStart === 0) hunk.newStart = fresh;
      hunk.oldCount += 1;
      hunk.newCount += 1;
    } else if (side.old !== "") {
      hunk.lines.push(`-${side.text}`);
      if (hunk.oldStart === 0) hunk.oldStart = old;
      hunk.oldCount += 1;
    } else if (side.new !== "") {
      hunk.lines.push(`+${side.text}`);
      if (hunk.newStart === 0) hunk.newStart = fresh;
      hunk.newCount += 1;
    } else {
      break;
    }
    index += 1;
  }

  closeHunk();
  return changes.length === 0 ? null : { changes, consumed: index };
}

function patchOf(change: FileChange): string {
  const added = change.verb === "Added";
  const removed = change.verb === "Removed";
  const before = change.from === "" ? change.path : change.from;

  const rows: string[] = [
    added ? "--- /dev/null" : `--- a/${before}`,
    removed ? "+++ /dev/null" : `+++ b/${change.path}`,
  ];
  if (change.binary) rows.push(" (binary)");

  for (const hunk of change.hunks) {
    rows.push(
      `@@ -${String(hunk.oldCount === 0 ? 0 : hunk.oldStart)},${String(hunk.oldCount)} +${String(
        hunk.newCount === 0 ? 0 : hunk.newStart,
      )},${String(hunk.newCount)} @@`,
    );
    rows.push(...hunk.lines);
  }
  return rows.join("\n");
}

const binaryOf = (changes: readonly FileChange[]): string => {
  const binary = changes.filter((change) => change.binary).length;
  return binary === 0 ? "" : countedAs(binary, "binary", "binary");
};

export const changeLens: Lens = {
  id: "change",
  name: "jj change",

  rank: 20,

  match(input) {
    if (headOf(input.lines[0] ?? "") === null) return 0;
    const read = changesOf(input.lines);
    if (read === null) return 0;

    let lines = 0;
    for (const change of read.changes)
      for (const hunk of change.hunks) lines += hunk.lines.length;

    return lines >= 2 ? 0.95 : lines === 1 ? 0.7 : 0;
  },

  read(input) {
    const read = changesOf(input.lines);
    if (read === null) return null;

    let added = 0;
    let removed = 0;
    for (const change of read.changes)
      for (const hunk of change.hunks)
        for (const line of hunk.lines) {
          if (line.startsWith("+")) added += 1;
          else if (line.startsWith("-")) removed += 1;
        }

    return {
      caption: partsLine(
        counted(read.changes.length, "file"),
        binaryOf(read.changes),
        added === 0 ? "" : `+${String(added)}`,
        removed === 0 ? "" : `\u2212${String(removed)}`,
      ),
      blocks: read.changes.map((change) => ({
        kind: "patch" as const,
        patch: patchOf(change),

        fileHeader: true,
      })),
      consumed: read.consumed,
    };
  },
};
