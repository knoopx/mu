import type { Lens, LensInput } from "../../core/lib/lenses/types";
import { counted, partsLine } from "../../core/lib/agent/toolText";
import { MAX_LENS_ROWS } from "../../core/lib/lenses/budgets";
import { commandWordsOf } from "../../core/lib/lenses/command";

/**
 * The line that opens a commit in git's long form: the word, the hash, and the
 * refs standing on it — `(HEAD -> main, origin/main)` — which git prints only
 * where a ref actually points there.
 */
const COMMIT_HEAD = /^commit[ \t]+(?<hash>[0-9a-f]{7,40})\b(?<refs>.*)$/;

/**
 * The metadata between the hash and the message. git names the author and the
 * date; `--format=fuller` splits the date in two, an annotated tag names
 * itself, and jj puts its change id and the author's own name in the same
 * column, so the keys are read by what they answer with rather than by name.
 */
const FIELD = /^(?<key>[A-Za-z][A-Za-z -]{0,14})[ \t]*:[ \t]*(?<value>.*)$/;

const WHO = /^(author|author name|committer)$/i;

const WHEN = /^(date|authordate|commitdate|committer date)$/i;

/** git and jj both hang a commit message four spaces off the margin. */
const HANG = /^ {4,}\S/;

/**
 * A `--stat` line hangs deeper than four spaces for a deep path, so the hang
 * alone does not say "message": the count column git puts after the path does.
 */
const TALLY = /\S[ \t]+\|[ \t]*\d/;

const MONTHS: readonly string[] = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** git's own stamp: `Mon Oct 26 21:28:35 2026 +0100`, in a fixed English. */
const GIT_STAMP =
  /^[A-Z][a-z]{2} (?<month>[A-Z][a-z]{2}) (?<day>\d{1,2}) (?<clock>\d{2}:\d{2})(?::\d{2})? (?<year>\d{4})/;

/** jj's stamp, and `git log --date=iso`: already a date and a clock. */
const PLAIN_STAMP =
  /^(?<date>\d{4}-\d{2}-\d{2})[ T]+(?<clock>\d{2}:\d{2})(?::\d{2})?/;

const pair = (value: number): string => String(value).padStart(2, "0");

/** The commit's moment as one sortable column, whatever stamped it. */
function stampOf(value: string): string {
  const git = GIT_STAMP.exec(value);
  const month = git === null ? -1 : MONTHS.indexOf(git.groups?.["month"] ?? "");
  if (git !== null && month >= 0)
    return `${git.groups?.["year"] ?? ""}-${pair(month + 1)}-${pair(
      Number(git.groups?.["day"] ?? 0),
    )} ${git.groups?.["clock"] ?? ""}`;

  const plain = PLAIN_STAMP.exec(value);
  if (plain !== null)
    return `${plain.groups?.["date"] ?? ""} ${plain.groups?.["clock"] ?? ""}`;
  return value.trim();
}

/** Who wrote it: the name git prints before the address, jj's bracket dropped. */
function authorOf(value: string): string {
  const name = value.split("<")[0] ?? "";
  return name.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

/**
 * The ref a commit is on. A remote's HEAD and the local HEAD are git saying
 * where the cursor stands, not the branch a reader would name the commit by.
 */
function refOf(refs: string): string {
  const names = refs
    .replace(/[()]/g, "")
    .split(",")
    .map((name) =>
      name
        .replace(/^[ \t]*HEAD[ \t]*->[ \t]*/, "")
        .replace(/^[ \t]*tag:[ \t]*/, "")
        .trim(),
    )
    .filter((name) => name !== "" && !/(^|\/)HEAD$/.test(name));
  return names[0] ?? "";
}

interface Commit {
  hash: string;

  /** the branch or tag git says stands on this commit, "" when none does */
  ref: string;

  author: string;
  when: string;

  subject: string;
  body: string[];
}

const headOf = (line: string): { hash: string; ref: string } | null => {
  const found = COMMIT_HEAD.exec(line);
  if (found === null) return null;
  return {
    hash: found.groups?.["hash"] ?? "",
    ref: refOf(found.groups?.["refs"] ?? ""),
  };
};

/** A line of the message: hung off the margin, and not a `--stat` line. */
const messageLine = (line: string): boolean =>
  HANG.test(line) && !TALLY.test(line);

const nextText = (lines: readonly string[], from: number): number => {
  let at = from;
  while (at < lines.length && (lines[at] ?? "").trim() === "") at += 1;
  return at;
};

/**
 * Reads the commits a long-form log printed, and where its answer stops.
 *
 * A commit is its hash line, the metadata under it, and the message hung below
 * a blank line; blank lines stand between the message's paragraphs, so a blank
 * only closes the message when nothing hung follows it.
 */
function commitsOf(
  lines: readonly string[],
): { commits: Commit[]; consumed: number } | null {
  const commits: Commit[] = [];
  let index = 0;

  while (index < lines.length) {
    const head = headOf((lines[index] ?? "").trim());
    if (head === null) break;

    const commit: Commit = {
      ...head,
      author: "",
      when: "",
      subject: "",
      body: [],
    };
    index += 1;

    while (index < lines.length) {
      const line = lines[index] ?? "";
      if (line.trim() === "") break;

      const field = FIELD.exec(line);
      const key = (field?.groups?.["key"] ?? "").trim().toLowerCase();
      if (field === null || key === "") break;
      const value = (field.groups?.["value"] ?? "").trim();

      if (WHO.test(key) && commit.author === "")
        commit.author = authorOf(value);
      else if (WHEN.test(key) && commit.when === "")
        commit.when = stampOf(value);
      index += 1;
    }

    while (index < lines.length) {
      const line = lines[index] ?? "";
      if (messageLine(line)) {
        const text = line.trim();
        if (commit.subject === "") commit.subject = text;
        else commit.body.push(text);
        index += 1;
        continue;
      }
      if (line.trim() !== "") break;

      // A blank inside the message separates two paragraphs; a blank before
      // anything unhung closes it, and the stat or patch below is another answer.
      const ahead = nextText(lines, index + 1);
      if (ahead >= lines.length || !messageLine(lines[ahead] ?? "")) break;
      index = ahead;
    }

    commits.push(commit);

    while (index < lines.length && (lines[index] ?? "").trim() === "")
      index += 1;
    if (index < lines.length && headOf((lines[index] ?? "").trim()) === null)
      break;
  }

  return commits.length === 0 ? null : { commits, consumed: index };
}

/** The message a row can carry before the rest folds under a count. */
const MAX_MESSAGE_LINES = 8;

const shortOf = (hash: string): string =>
  hash.length <= 8 ? hash : hash.slice(0, 8);

const LOGGERS: readonly string[] = [
  "git show",
  "git log",
  "git cat-file",
  "git",
  "jj show",
  "jj log",
  "jj",
];

const logging = (input: LensInput): boolean =>
  commandWordsOf(input.shape).some((word) => LOGGERS.includes(word));

export const commitLens: Lens = {
  id: "commit",
  name: "commit",

  rank: 25,

  match(input) {
    if (headOf((input.lines[0] ?? "").trim()) === null) return 0;

    const read = commitsOf(input.lines);
    if (read === null) return 0;
    const one = read.commits[0];
    if (one === undefined) return 0;

    const named = one.author !== "" || one.when !== "";
    const told = one.subject !== "";
    if (!named && !told) return 0;

    let base = named && told ? 0.8 : 0.72;
    if (read.commits.length > 1) base += 0.05;
    return logging(input) ? Math.min(0.95, base + 0.15) : base;
  },

  read(input) {
    const read = commitsOf(input.lines);
    if (read === null) return null;

    let folded = 0;
    for (const commit of read.commits)
      folded += Math.max(0, commit.body.length - MAX_MESSAGE_LINES);

    const authors = new Set(
      read.commits.map((commit) => commit.author).filter((who) => who !== ""),
    );
    const hidden = Math.max(0, read.commits.length - MAX_LENS_ROWS);

    return {
      caption: partsLine(
        counted(read.commits.length, "commit"),
        authors.size > 1 ? counted(authors.size, "author") : "",
        folded === 0 ? "" : `${String(folded)} message lines folded`,
      ),

      blocks: [
        {
          kind: "rows",
          rows: read.commits.slice(0, MAX_LENS_ROWS).map((commit, index) => ({
            key: `${commit.hash}-${String(index)}`,
            id: shortOf(commit.hash),

            primary:
              commit.subject === "" ? "(no description)" : commit.subject,
            ...(commit.subject === "" ? { primaryMuted: true } : {}),

            secondary: partsLine(commit.author, commit.when),
            badge: commit.ref,
            ...(commit.ref === "" ? {} : { badgeOn: "lead" as const }),

            members: commit.body.slice(0, MAX_MESSAGE_LINES),
          })),
          hidden,
        },
      ],

      consumed: read.consumed,
      ...(folded === 0 ? {} : { folded }),
    };
  },
};
