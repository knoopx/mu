import type { CommandShape, Lens, LensInput, Stage } from "../lib/lenses/types";
import { counted, countedAs, partsLine } from "../lib/agent/toolText";
import { MAX_CONTEXT_LINES, MAX_LENS_ROWS } from "../lib/lenses/budgets";
import { operandsOf, type FlagShape } from "../lib/lenses/command";

const HIT = /^(?<file>[^\s:][^:\n]*?):(?<line>\d+):(?<text>.*)$/;

const BARE_HIT = /^(?<line>\d+):(?<text>.*)$/;

const CONTEXT = /^(?<line>\d+)-(?<text>.*)$/;

const PATH_CONTEXT = /^(?<file>[^\s:][^:\s]*?)-(?<line>\d+)-(?<text>.*)$/;

const GROUP_RULE = /^--$/;

// A hit's address is one word: the path and the line it stands on, the way a
// compiler prints a finding's place. The line does not get a column of its own,
// because a number over there says nothing until you know which file it counts.
export const addressOf = (path: string, line: number): string => {
  const place = line === 0 ? "" : String(line);
  if (path === "") return place;
  return place === "" ? path : `${path}:${place}`;
};

// The path a printed address holds, with the line cut off its end. A bare
// number holds no path at all: the hit came from a stream, not from a file.
export const pathOfAddress = (printed: string): string => {
  const address = printed.trim();
  const cut = /(?<=.):\d+$/u.exec(address);
  if (cut === null) return "";
  return address.slice(0, cut.index);
};

const SEARCH_PROGRAMS: readonly string[] = [
  "rg",
  "grep",
  "egrep",
  "fgrep",
  "ag",
  "ack",
  "ack-grep",
  "pt",
];

const FLAGS: FlagShape = {
  value: new Set([
    "-A",
    "-B",
    "-C",
    "-e",
    "-f",
    "-m",
    "-d",
    "-g",
    "-M",
    "-b",
    "--include",
    "--exclude",
    "--glob",
    "--max-count",
    "--context",
    "--after-context",
    "--before-context",
    "--file",
    "--regexp",
    "--color",
  ]),

  joined: /^-(?:[ABCme]|-(?:include|exclude|glob|max-count|context|color))[=-]/,
};

function isPath(word: string): boolean {
  if (word === "" || /^\d+$/.test(word)) return false;
  if (/[*?{}[\]()$|]/.test(word)) return false;
  return /[/.]/.test(word) || /^[A-Za-z_-]+$/.test(word);
}

function searchedFileOf(shape: CommandShape): string {
  for (const stage of shape.stages) {
    if (!searchedStage(stage)) continue;
    const words = operandsOf(stage, FLAGS);

    const targets = words.slice(1).filter(isPath);
    if (targets.length === 1) return targets[0] ?? "";
    if (targets.length > 1) return "";
  }
  return "";
}

interface Neighbour {
  file: string;
  line: number;

  text: string;
}

interface Found {
  file: string;
  line: number;

  text: string;

  before: Neighbour[];

  after: Neighbour[];
}

interface Hits {
  found: Found[];

  consumed: number;

  bare: boolean;
}

const stampedNeighbourOf = (line: string): Neighbour | null => {
  const found = PATH_CONTEXT.exec(line);
  const file = found?.groups?.["file"] ?? "";
  const place = found?.groups?.["line"] ?? "";
  if (file === "" || place === "") return null;

  if (!/[/.]/.test(file) && !/^\w+$/.test(file)) return null;
  return {
    file,
    line: Number(place),
    text: (found?.groups?.["text"] ?? "").replace(/\s+$/, ""),
  };
};

function hitOf(
  line: string,
): { file: string; line: number; text: string } | null {
  const found = HIT.exec(line);
  const file = found?.groups?.["file"] ?? "";
  const place = found?.groups?.["line"] ?? "";
  if (file !== "" && place !== "") {
    if (!/[/.]/.test(file) && !/^\w+$/.test(file)) return null;

    if (/\s/.test(file) && stampedNeighbourOf(line) !== null) return null;
    return { file, line: Number(place), text: found?.groups?.["text"] ?? "" };
  }
  return null;
}

const bareHitOf = (line: string): { line: number; text: string } | null => {
  const found = BARE_HIT.exec(line);
  const place = found?.groups?.["line"] ?? "";
  if (place === "") return null;
  return { line: Number(place), text: found?.groups?.["text"] ?? "" };
};

const neighbourOf = (line: string): Neighbour | null => {
  const found = CONTEXT.exec(line);
  const place = found?.groups?.["line"] ?? "";
  if (place !== "") {
    return {
      file: "",
      line: Number(place),
      text: (found?.groups?.["text"] ?? "").replace(/\s+$/, ""),
    };
  }
  return stampedNeighbourOf(line);
};

function hitsOf(lines: readonly string[], hint: string): Hits {
  const found: Found[] = [];
  const before: Neighbour[] = [];
  let end = 0;
  let consumed = 0;
  let bare = false;

  while (end < lines.length) {
    const line = lines[end] ?? "";
    if (line.trim() === "") break;
    if (GROUP_RULE.test(line)) {
      end += 1;
      continue;
    }

    const own = hitOf(line);
    let place = own?.line ?? 0;
    let text = own?.text ?? "";
    let file = own?.file ?? "";

    const stamp = own?.file ?? "";
    if (own === null) {
      const single = bareHitOf(line);
      const neighbour = neighbourOf(line);
      if (single === null) {
        if (neighbour === null) break;
        before.push(neighbour);
        end += 1;
        continue;
      }
      place = single.line;
      text = single.text;
      file = hint;
      bare = true;
    }

    if (text.trim() === "") break;

    const above = before.filter((neighbour) => neighbour.file === stamp);
    before.length = 0;
    const below: Neighbour[] = [];
    let next = end + 1;
    while (next < lines.length) {
      const neighbour = neighbourOf(lines[next] ?? "");
      if (neighbour === null || neighbour.file !== stamp) break;
      below.push(neighbour);
      next += 1;
    }

    found.push({ file, line: place, text, before: above, after: below });
    consumed = next;
    end = next;
  }

  while (
    consumed > 0 &&
    consumed < lines.length &&
    GROUP_RULE.test(lines[consumed] ?? "")
  )
    consumed += 1;

  return { found, consumed, bare };
}

const searchedStage = (stage: Stage): boolean =>
  SEARCH_PROGRAMS.includes(stage.program) ||
  SEARCH_PROGRAMS.includes(stage.sub);

const searched = (input: LensInput): boolean =>
  input.shape.stages.some(searchedStage);

export const searchLens: Lens = {
  id: "search",
  name: "search hits",

  rank: 60,

  statesAbove: false,

  match(input) {
    const searchedRun = searched(input);
    const hits = hitsOf(
      input.lines,
      searchedRun ? searchedFileOf(input.shape) : "",
    );
    if (hits.found.length === 0) return 0;
    if (hits.bare && !searchedRun) return 0;

    const considered = input.lines.filter((line) => line.trim() !== "").length;
    const covered = input.lines
      .slice(0, hits.consumed)
      .filter((line) => line.trim() !== "").length;
    const share = considered === 0 ? 0 : covered / considered;
    if (share < 0.6) return 0;

    const known = searchedRun ? 0.2 : 0;
    const sure = input.shape.parsed ? 0.05 : 0;
    return Math.min(0.95, 0.6 + Math.min(0.2, share * 0.2) + known + sure);
  },

  read(input) {
    const hits = hitsOf(
      input.lines,
      searched(input) ? searchedFileOf(input.shape) : "",
    );
    if (hits.found.length === 0) return null;

    const files = new Set<string>();
    for (const hit of hits.found) if (hit.file !== "") files.add(hit.file);

    const shownOf = (list: readonly Neighbour[]): Neighbour[] =>
      list.filter((neighbour) => neighbour.text !== "");

    const half = Math.ceil(MAX_CONTEXT_LINES / 2);

    const rows = hits.found.map((hit, index) => {
      const above = shownOf(hit.before).slice(-half);
      const below = shownOf(hit.after).slice(
        0,
        MAX_CONTEXT_LINES - above.length,
      );
      const context = [...above, ...below];

      const alone = context.length === 0;
      return {
        key: `${hit.file}:${String(hit.line)}:${String(index)}`,
        primary: hit.text.trim(),
        secondary: addressOf(hit.file, hit.line),
        badge: "",

        file: { path: hit.file, line: hit.line },

        source: {
          lines: alone
            ? [hit.text.trim()]
            : [
                ...above.map((neighbour) => neighbour.text),
                hit.text,
                ...below.map((neighbour) => neighbour.text),
              ],
          at: above.length,
        },

        ...(context.length === 0
          ? {}
          : { members: context.map((n) => n.text) }),
      };
    });

    const hidden = Math.max(0, rows.length - MAX_LENS_ROWS);

    const printed = hits.found.reduce(
      (sum, hit) =>
        sum + shownOf(hit.before).length + shownOf(hit.after).length,
      0,
    );
    return {
      caption: partsLine(
        counted(rows.length, "hit"),
        files.size === 0 ? "" : counted(files.size, "file"),
        printed === 0
          ? ""
          : countedAs(printed, "context line", "context lines"),
      ),
      blocks: [{ kind: "rows", rows: rows.slice(0, MAX_LENS_ROWS), hidden }],
      consumed: hits.consumed,
    };
  },
};
