import type { Lens, LensInput } from "../../core/lib/lenses/types";
import { counted, partsLine } from "../../core/lib/agent/toolText";
import { MAX_LENS_ROWS } from "../../core/lib/lenses/budgets";
import { commandWordsOf } from "../../core/lib/lenses/command";

const COMMIT_LINE = /^(?<hash>[0-9a-f]{7,40})[ \t]+(?<subject>.*)$/;

const GRAPH_MARK = /^[\s│├└─╮╯╲╱|\\@○◐●×✕◆◇~]+/;

const NODE_LINE =
  /^(?<change>[0-9a-z]{8,16})[ \t]+(?<author>\S+@\S+)[ \t]+(?<date>\d{4}-\d{2}-\d{2})[ \t]+(?<time>\d\d:\d\d:\d\d)[ \t]+(?<hash>[0-9a-f]{7,40})(?<rest>.*)$/;

interface Change {
  change: string;
  author: string;
  when: string;
  hash: string;
  description: string;
}

const bareOf = (line: string): string => line.replace(GRAPH_MARK, "");

function nodeOf(line: string): Omit<Change, "description"> | null {
  const found = NODE_LINE.exec(bareOf(line));
  if (found === null) return null;
  const at = found.groups ?? {};
  return {
    change: at["change"] ?? "",
    author: at["author"] ?? "",
    when: `${at["date"] ?? ""} ${at["time"] ?? ""}`.trim(),
    hash: at["hash"] ?? "",
  };
}

function graphOf(
  lines: readonly string[],
): { changes: Change[]; end: number } | null {
  const changes: Change[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim() === "") {
      if (changes.length > 0) break;
      index += 1;
      continue;
    }

    const node = nodeOf(line);
    if (node === null) break;

    const held = [
      (bareOf(line).match(NODE_LINE)?.groups?.["rest"] ?? "").trim(),
    ];
    let next = index + 1;
    while (next < lines.length) {
      const follow = lines[next] ?? "";
      if (follow.trim() === "" || nodeOf(follow) !== null) break;
      held.push(bareOf(follow).trim());
      next += 1;
    }

    changes.push({
      ...node,
      description: held.filter((part) => part !== "").join(" "),
    });
    index = next;
  }

  if (changes.length < 2) return null;
  return { changes, end: index };
}

const HEX_MARK = /[a-f]/;

const LONG_HEADER = /^(commit|Author|Date|commit-tree|Change-ID)\b/;

const commitOf = (
  line: string,
  logged: boolean,
): { hash: string; subject: string } | null => {
  const found = COMMIT_LINE.exec(line);
  if (found === null) return null;
  const hash = found.groups?.["hash"] ?? "";
  if (!logged && !HEX_MARK.test(hash)) return null;
  return { hash, subject: (found.groups?.["subject"] ?? "").trim() };
};

const LOGGING = (input: LensInput): boolean =>
  commandWordsOf(input.shape).some((word) =>
    ["git log", "git", "gitk", "tl", "jj log"].includes(word),
  );

export const commitsLens: Lens = {
  id: "commits",
  name: "commits",

  rank: 90,

  match(input) {
    if (LONG_HEADER.test(input.lines[0]?.trim() ?? "")) return 0;
    if (graphOf(input.lines) !== null) {
      return LOGGING(input) ? 0.95 : 0.72;
    }
    const logged = LOGGING(input);
    let read = 0;
    for (const line of input.lines.slice(0, 24)) {
      if (line.trim() === "") continue;
      if (commitOf(line, logged) === null) break;
      read += 1;
    }
    if (read < 2) return 0;
    const considered = input.lines.filter((line) => line.trim() !== "");
    const share = read / Math.max(1, Math.min(24, considered.length));
    const base = 0.5 + Math.min(0.3, share * 0.3);
    return LOGGING(input) ? Math.min(0.9, base + 0.12) : base;
  },

  read(input) {
    const graph = graphOf(input.lines);
    if (graph !== null) {
      const shown = graph.changes.slice(0, MAX_LENS_ROWS);
      return {
        caption: counted(graph.changes.length, "change"),
        blocks: [
          {
            kind: "rows",
            rows: shown.map((change) => ({
              key: `${change.change}-${change.hash}`,
              id: change.change,
              primary:
                change.description === ""
                  ? "(no description)"
                  : change.description,
              ...(change.description === "" ? { primaryMuted: true } : {}),
              secondary: partsLine(change.author, change.when),
              badge: "",
              trailing: change.hash,
            })),
            hidden: Math.max(0, graph.changes.length - MAX_LENS_ROWS),
          },
        ],
        consumed: graph.end,
      };
    }

    const logged = LOGGING(input);
    const commits: { hash: string; subject: string }[] = [];
    let end = 0;

    while (end < input.lines.length) {
      const line = input.lines[end] ?? "";
      if (line.trim() === "") break;
      const commit = commitOf(line, logged);
      if (commit === null) break;
      commits.push(commit);
      end += 1;
    }
    if (commits.length === 0) return null;

    const hidden = Math.max(0, commits.length - MAX_LENS_ROWS);
    return {
      caption: counted(commits.length, "commit"),
      blocks: [
        {
          kind: "rows",
          rows: commits.slice(0, MAX_LENS_ROWS).map((commit, index) => ({
            key: `${commit.hash}-${String(index)}`,
            id: commit.hash,

            primary:
              commit.subject === "" ? "(no description)" : commit.subject,
            ...(commit.subject === "" ? { primaryMuted: true } : {}),
            secondary: "",
            badge: "",
          })),
          hidden,
        },
      ],
      consumed: end,
    };
  },
};
