import { existsSync } from "node:fs";
import { join } from "node:path";
import { findWorkspaceRoot, vcs, vcsHunk } from "./repo";
import type {
  ConflictRow,
  HistoryRow,
  HunkRow,
  LogRow,
  OplogRow,
  RevisionIds,
  SplitOutcome,
} from "../types";

export const NOT_A_REPO =
  "This folder is not a tracked repository, so there is no change stack to read. Open a window for a folder that is a repository, or ask the user which folder to work in.";

const IDS_TEMPLATE = 'commit_id.short() ++ "\\t" ++ change_id.short()';

export function jjRoot(): string | null {
  const root = findWorkspaceRoot();
  return existsSync(join(root, ".jj")) ? root : null;
}

const pair = (line: string): RevisionIds => {
  const parts = line.trim().split("\t");
  return { git: parts[0] ?? "", change: parts[1] ?? "" };
};

async function render(rev: string, template: string): Promise<string> {
  if (rev.trim().length === 0) return "";
  const res = await vcs([
    "log",
    "-r",
    rev,
    "--no-graph",
    "--color",
    "never",
    "-T",
    template,
  ]);
  if (res.code !== 0) return "";
  return res.stdout;
}

async function template(rev: string, template: string): Promise<string> {
  return (await render(rev, template)).split("\n")[0] ?? "";
}

export async function resolveIds(rev: string): Promise<RevisionIds> {
  return pair(await template(rev, IDS_TEMPLATE));
}

export async function resolveDescription(rev: string): Promise<string> {
  return (await render(rev, "description")).trim();
}

export interface WriteOutcome {
  error: string;
}

export async function runDescribe(
  rev: string,
  message: string,
): Promise<WriteOutcome> {
  const res = await vcs(["describe", "-r", rev, "-m", message]);
  return {
    error: res.code === 0 ? "" : cliFailure("jj describe", res),
  };
}

export async function runSquash(
  from: string,
  into: string,
  message: string,
): Promise<WriteOutcome> {
  const res = await vcs([
    "squash",
    "--from",
    from,
    "--into",
    into,
    "-m",
    message,
  ]);
  return {
    error: res.code === 0 ? "" : cliFailure("jj squash", res),
  };
}

export async function isConflicted(rev: string): Promise<boolean> {
  return (await template(rev, 'if(self.conflict(), "1", "")')) === "1";
}

export async function isEmptyChange(rev: string): Promise<boolean> {
  return (await template(rev, 'if(self.empty(), "1", "")')) === "1";
}

export async function resolveParents(rev: string): Promise<RevisionIds> {
  return pair(
    await template(
      rev,
      'parents.map(|c| c.commit_id().short()).join(",") ++ "\\t" ++ ' +
        'parents.map(|c| c.change_id().short()).join(",")',
    ),
  );
}

export interface NewChangeOptions {
  parent: string;
  insertAfter: string;
  message: string;
}

export async function runNewChange(
  options: NewChangeOptions,
): Promise<WriteOutcome> {
  const args = ["new"];
  if (options.insertAfter.length > 0)
    args.push("--insert-after", options.insertAfter);
  if (options.parent.length > 0) args.push(options.parent);
  args.push("-m", options.message);

  const res = await vcs(args);
  return {
    error: res.code === 0 ? "" : cliFailure("jj new", res),
  };
}

export async function runFileSplit(
  rev: string,
  files: readonly string[],
  message: string,
): Promise<SplitOutcome> {
  const res = await vcs(["split", "-r", rev, ...files, "-m", message]);
  if (res.code !== 0)
    return {
      status: "failed",
      selected: { git: "", change: "" },
      remaining: { git: "", change: "" },
      error: cliFailure("jj split", res),
    };
  return readSplitOutput(res.stdout, res.stderr, "jj split");
}

export async function runHunkSplit(
  rev: string,
  spec: string,
  message: string,
): Promise<SplitOutcome> {
  const res = await vcsHunk(["split", "-r", rev, spec, message]);
  if (res.code !== 0)
    return {
      status: "failed",
      selected: { git: "", change: "" },
      remaining: { git: "", change: "" },
      error: cliFailure("jj-hunk split", res),
    };
  return readSplitOutput(res.stdout, res.stderr, "jj-hunk split");
}

export async function rebaseAfter(
  change: string,
  insertAfter: string,
): Promise<string> {
  const res = await vcs([
    "rebase",
    "-r",
    change,
    "--insert-after",
    insertAfter,
  ]);
  return res.code === 0 ? "" : cliFailure("jj rebase", res);
}

export interface HunkListOutcome {
  status: "ok" | "empty" | "failed";
  rows: HunkRow[];
  error: string;
}

export async function runHunkList(
  rev: string,
  files?: string,
): Promise<HunkListOutcome> {
  const globs = (files ?? "")
    .split(",")
    .map((glob) => glob.trim())
    .filter((glob) => glob.length > 0);
  const args = ["list", "-r", rev, "--format", "json"];
  for (const glob of globs) args.push("-i", glob);
  const res = await vcsHunk(args);
  if (res.code !== 0)
    return {
      status: "failed",
      rows: [],
      error: cliFailure("jj-hunk list", res),
    };

  let parsed: unknown;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    return {
      status: "failed",
      rows: [],
      error: "invalid JSON from jj-hunk list",
    };
  }

  const filesOut = (parsed as { files?: unknown }).files;
  const rows: HunkRow[] = [];
  for (const file of Array.isArray(filesOut) ? filesOut : []) {
    const record = file as { path?: unknown; hunks?: unknown };
    const path = typeof record.path === "string" ? record.path : "";
    const hunks = Array.isArray(record.hunks) ? record.hunks : [];
    for (const hunk of hunks) {
      const h = hunk as {
        id?: unknown;
        type?: unknown;
        before?: { start?: unknown; lines?: unknown };
        after?: { start?: unknown; lines?: unknown };
      };
      rows.push({
        file: path,
        hunk: typeof h.id === "string" ? h.id : "",
        type: typeof h.type === "string" ? h.type : "",
        before: range(h.before),
        after: range(h.after),
      });
    }
  }
  return {
    status: rows.length === 0 ? "empty" : "ok",
    rows,
    error: "",
  };
}

export function hunkEntries(
  hunks: readonly string[],
): Array<{ file: string; hunk: string }> {
  return hunks
    .map((entry) => {
      const at = entry.indexOf("=");
      return at < 0
        ? { file: "", hunk: "" }
        : {
            file: entry.slice(0, at).trim(),
            hunk: entry.slice(at + 1).trim(),
          };
    })
    .filter((entry) => entry.file.length > 0 && entry.hunk.length > 0);
}

export function hunkSpec(
  entries: readonly { file: string; hunk: string }[],
): string {
  const files: Record<string, { ids: string[] }> = {};
  for (const entry of entries)
    (files[entry.file] ??= { ids: [] }).ids.push(entry.hunk);
  return JSON.stringify({ files, default: "reset" });
}

function range(part: { start?: unknown; lines?: unknown } | undefined): string {
  const start = typeof part?.start === "number" ? part.start : 0;
  const lines = typeof part?.lines === "number" ? part.lines : 0;
  return `${String(start)}-${String(lines)}`;
}

function cliError(res: { stdout: string; stderr: string }): string {
  const stderr = res.stderr.trim();
  return stderr.length > 0 ? stderr : res.stdout.trim();
}

function cliFailure(
  command: string,
  res: { code: number; stdout: string; stderr: string },
): string {
  return `${command} failed (exit ${String(res.code)}): ${cliError(res)}`;
}

const SPLIT_LINE = /^(Selected|Remaining) changes ?\s*:\s*/;

function readSplitOutput(
  stdout: string,
  stderr: string,
  label: string,
): SplitOutcome {
  const lines = `${stdout}\n${stderr}`.split("\n");
  const selected = { git: "", change: "" };
  const remaining = { git: "", change: "" };
  let warned = false;
  for (const line of lines) {
    const text = line.trim();
    const match = SPLIT_LINE.exec(text);
    if (match !== null) {
      const words = text
        .slice(match[0]!.length)
        .split(/\s+/)
        .filter((w) => w.length > 0);
      const target = match[1] === "Selected" ? selected : remaining;
      target.change = words[0] ?? "";
      target.git = words[1] ?? "";
    }
    if (text.includes("No changes have been selected")) warned = true;
  }

  if (selected.change.length === 0 || remaining.change.length === 0)
    return {
      status: "failed",
      selected,
      remaining,
      error: `could not parse the selected/remaining change identities from ${label} output`,
    };

  if (warned)
    return {
      status: "empty-selected",
      selected,
      remaining,
      error:
        "empty selection: the named files or hunk ids match nothing in this revision, so the selected commit is empty — verify them against the revision's changes",
    };

  return { status: "ok", selected, remaining, error: "" };
}

const rowsFrom = (text: string): string[] =>
  text
    .trim()
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

const cells = (line: string): string[] => line.split("\t");

function logRows<R>(
  stdout: string,
  offset: number,
  row: (fields: string[]) => R,
): R[] {
  return rowsFrom(stdout)
    .slice(offset)
    .map((line) => row(cells(line)));
}

export function relativeToRoot(path: string): string {
  const root = findWorkspaceRoot();
  const prefix = `${root}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

const LOG_FIELDS =
  'change_id.short() ++ "\\t" ++ commit_id.short() ++ "\\t" ++ author.email() ++ "\\t" ++ ' +
  'format_timestamp(author.timestamp()) ++ "\\t" ++ description.first_line() ++ "\\t" ++ ' +
  'parents.map(|c| c.commit_id().short()).join(" ") ++ "\\t" ++ ' +
  'if(self.contained_in("@"), "1", "")';

const LOG_REF = 'bookmarks.join(", ") ++ "\\t" ++ tags.join(", ")';
const LOG_TEMPLATE = `${LOG_FIELDS} ++ "\\t" ++ ${LOG_REF} ++ "\\n"`;

export interface LogQuery {
  rev?: string;
  bookmark?: string;
  limit?: number;
  offset?: number;
  oldestFirst?: boolean;
}

export interface LogOutcome {
  status: "ok" | "empty" | "failed";
  revset: string;
  rows: LogRow[];
  error: string;
}

export async function runLog(query: LogQuery): Promise<LogOutcome> {
  const revset = [
    (query.rev ?? "").trim(),
    (query.bookmark ?? "").trim().length > 0
      ? `bookmarks(${query.bookmark!.trim()})`
      : "",
  ]
    .filter((part) => part.length > 0)
    .join(" & ");

  const limit = query.limit ?? 25;
  const offset = query.offset ?? 0;
  const args = [
    "log",
    "--no-graph",
    "-n",
    String(limit + offset),
    "-T",
    LOG_TEMPLATE,
  ];
  if (revset.length > 0) args.push("-r", revset);
  if (query.oldestFirst === true) args.push("--reversed");

  const res = await vcs(args);
  if (res.code !== 0)
    return {
      status: "failed",
      revset,
      rows: [],
      error: cliFailure("jj log", res),
    };

  const rows = logRows(res.stdout, offset, (f) => ({
    change: f[0] ?? "",
    commit: f[1] ?? "",
    author: f[2] ?? "",
    date: f[3] ?? "",
    description: f[4] ?? "",
    parents: f[5] ?? "",
    current: (f[6] ?? "") === "1",
    bookmarks: f[7] ?? "",
    tags: f[8] ?? "",
  }));
  return {
    status: rows.length === 0 ? "empty" : "ok",
    revset,
    rows,
    error: "",
  };
}

const HISTORY_TEMPLATE =
  'concat(commit_id.short(), "\\t", change_id.short(), "\\t", author.email(), "\\t", ' +
  'format_timestamp(author.timestamp()), "\\t", ' +
  'if(self.contained_in("@"), "1", ""), "\\t", description.first_line(), "\\n")';

export interface HistoryOutcome {
  status: "ok" | "empty" | "failed";
  rows: HistoryRow[];
  error: string;
}

export async function runFileHistory(
  path: string,
  limit = 20,
  offset = 0,
): Promise<HistoryOutcome> {
  const rel = relativeToRoot(path);
  const looksLikeId =
    /^[0-9a-f]{7,64}$/.test(path) || /^[0-9a-z]{7 }$/.test(path);
  const revset = looksLikeId ? path : `files(root:"${rel}")`;

  const res = await vcs([
    "log",
    "--no-graph",
    "-n",
    String(limit + offset),
    "-r",
    revset,
    "-T",
    HISTORY_TEMPLATE,
  ]);
  if (res.code !== 0)
    return {
      status: "failed",
      rows: [],
      error: cliFailure("jj log", res),
    };

  const rows = logRows(res.stdout, offset, (f) => ({
    hash: f[0] ?? "",
    change: f[1] ?? "",
    author: f[2] ?? "",
    date: f[3] ?? "",

    current: (f[4] ?? "") === "1",
    subject: f[5] ?? "",
  }));
  return {
    status: rows.length === 0 ? "empty" : "ok",
    rows,
    error: "",
  };
}

function filterDiff(body: string, path: string): string {
  if (path.length === 0 || path === "*") return body;
  const sections: string[] = [];
  let current: string[] = [];
  for (const line of body.split("\n")) {
    if (line.startsWith("diff --git ")) {
      if (current.length > 0) sections.push(current.join("\n"));
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) sections.push(current.join("\n"));
  return sections
    .filter((section) => (section.split("\n")[0] ?? "").includes(path))
    .join("\n");
}

export interface DiffOutcome {
  status: "ok" | "empty" | "failed";
  body: string;
  lines: number;
  error: string;
}

export async function parentRev(from: string): Promise<string> {
  const res = await vcs([
    "log",
    "-r",
    `${from}-`,
    "-T",
    "change_id.short()",
    "--no-graph",
    "--color",
    "never",
  ]);
  if (res.code !== 0) return "";
  return (rowsFrom(res.stdout)[0] ?? "").trim();
}

export async function runDiff(
  path: string,
  from: string,
  to: string,
): Promise<DiffOutcome> {
  const args =
    to.length === 0
      ? ["diff", "--git", "-r", from]
      : ["diff", "--git", "--from", from, "--to", to];
  const res = await vcs(args);
  if (res.code !== 0)
    return {
      status: "failed",
      body: "",
      lines: 0,
      error: cliFailure("jj diff", res),
    };

  const body = filterDiff(res.stdout, relativeToRoot(path));
  const count = body.length === 0 ? 0 : body.split("\n").length;
  return {
    status: count === 0 ? "empty" : "ok",
    body,
    lines: count,
    error: "",
  };
}

const isBinary = (text: string): boolean =>
  text.includes("\u0000") ||
  /[\u0001-\u0008\u000B\u000C\u000E-\u001F]/.test(text);

export interface ShowOutcome {
  status: "ok" | "empty" | "binary" | "failed";
  body: string;
  lines: number;
  error: string;
}

export async function runFileShow(
  path: string,
  hash: string,
): Promise<ShowOutcome> {
  const rel = relativeToRoot(path);
  const res = await vcs(["file", "show", "--revision", hash, "--", rel]);
  const unsupported =
    res.code !== 0 &&
    (res.stderr.includes("unknown subcommand") ||
      res.stderr.includes("unknown argument") ||
      res.stdout.includes("unknown subcommand") ||
      res.stdout.includes("unknown argument"));

  if (res.code === 0) return showBody(res.stdout);

  if (!unsupported)
    return {
      status: "failed",
      body: "",
      lines: 0,
      error: cliFailure("jj file show", res),
    };

  const fallback = await vcs([
    "show",
    "-r",
    hash,
    "--format",
    "markdown",
    "--",
    rel,
  ]);
  if (fallback.code !== 0)
    return {
      status: "failed",
      body: "",
      lines: 0,
      error: `jj lacks \`file show\` support and the fallback failed (exit ${String(fallback.code)}): ${cliError(fallback)}`,
    };
  return showBody(fallback.stdout);
}

function showBody(body: string): ShowOutcome {
  if (isBinary(body))
    return { status: "binary", body: "", lines: 0, error: "" };
  const lines = body.length === 0 ? 0 : body.split("\n").length;
  return {
    status: lines === 0 ? "empty" : "ok",
    body,
    lines,
    error: "",
  };
}

export interface ConflictsOutcome {
  status: "ok" | "none" | "failed";
  scope: string;
  revisions: number;
  rows: ConflictRow[];
  note: string;
  error: string;
}

export async function runConflicts(rev: string): Promise<ConflictsOutcome> {
  const scope = rev.length > 0 ? `${rev}::conflicts()` : "@ & conflicts()";
  const found = await vcs([
    "log",
    "--no-graph",
    "-T",
    'change_id.short() ++ "\\t" ++ commit_id.short() ++ "\\n"',
    "-r",
    scope,
  ]);
  if (found.code !== 0)
    return {
      status: "failed",
      scope,
      revisions: 0,
      rows: [],
      note: "",
      error: cliFailure("jj log", found),
    };

  const revisions = rowsFrom(found.stdout).map((line) => {
    const f = cells(line);
    return { change: f[0] ?? "", commit: f[1] ?? "" };
  });
  if (revisions.length === 0)
    return {
      status: "none",
      scope,
      revisions: 0,
      rows: [],
      note: "",
      error: "",
    };

  const working = await vcs([
    "log",
    "--no-graph",
    "-T",
    'change_id.short() ++ "\\n"',
    "-r",
    "@",
  ]);
  const wc = rowsFrom(working.stdout)[0] ?? "";

  const rows: ConflictRow[] = [];
  const notes: string[] = [];
  for (const revision of revisions.slice(0, 25)) {
    const listed = await vcs(["resolve", "--list", "-r", revision.change]);
    if (listed.code !== 0) {
      notes.push(`jj resolve --list failed (exit ${String(listed.code)})`);
      continue;
    }
    for (const line of rowsFrom(listed.stdout)) {
      const tokens = line.split(/\s+/).filter((token) => token.length > 0);
      rows.push({
        change: revision.change,
        commit: revision.commit,
        path: tokens[0] ?? "",
        sides: tokens.slice(1).join(" "),
        working_copy: revision.change === wc,
      });
    }
  }

  return {
    status: "ok",
    scope,
    revisions: revisions.length,
    rows,
    note: notes.join("; "),
    error: "",
  };
}

const OPLOG_TEMPLATE =
  'id ++ "\\t" ++ time ++ "\\t" ++ parents.map(|p| p.id().short()).join(" ") ++ "\\t" ++ ' +
  'description.trim_end() ++ "\\n"';

export interface OplogOutcome {
  status: "ok" | "empty" | "failed";
  rows: OplogRow[];
  error: string;
}

export async function runOplog(
  limit = 25,
  offset = 0,
  oldestFirst = false,
): Promise<OplogOutcome> {
  const args = [
    "op",
    "log",
    "--no-graph",
    "-n",
    String(limit + offset),
    "-T",
    OPLOG_TEMPLATE,
  ];
  if (oldestFirst) args.push("--reversed");

  const res = await vcs(args);
  if (res.code !== 0)
    return {
      status: "failed",
      rows: [],
      error: cliFailure("jj op log", res),
    };

  const rows = rowsFrom(res.stdout)
    .slice(offset)
    .map((line) => {
      const f = cells(line);
      const op = f[0] ?? "";
      const description = f.slice(3).join("\t");
      return {
        op,
        time: f[1] ?? "",
        parents: f[2] ?? "",
        description,
      };
    });
  return {
    status: rows.length === 0 ? "empty" : "ok",
    rows,
    error: "",
  };
}

export interface OpPatchOutcome {
  status: "ok" | "empty" | "failed";
  patch: string;
  error: string;
}

const OP_DIFF_HEAD = /^\s+diff --git /;

function patchSpan(lines: readonly string[]): [number, number] | null {
  const first = lines.findIndex((line) => OP_DIFF_HEAD.test(line));
  if (first < 0) return null;
  let last = first;
  for (let i = lines.length - 1; i > first; i--) {
    if ((lines[i] ?? "").startsWith(" ")) {
      last = i;
      break;
    }
  }
  return [first, last];
}

export async function runOpPatch(op: string): Promise<OpPatchOutcome> {
  const wanted = op.trim();
  if (wanted.length === 0) return { status: "empty", patch: "", error: "" };

  const res = await vcs([
    "operation",
    "diff",
    "--op",
    wanted,
    "--git",
    "--color",
    "never",
  ]);
  if (res.code !== 0)
    return {
      status: "failed",
      patch: "",
      error: cliFailure("jj op diff", res),
    };

  const lines = res.stdout.split("\n");
  const span = patchSpan(lines);
  if (span === null) return { status: "empty", patch: "", error: "" };

  const [first, last] = span;
  const head = lines[first] ?? "";
  const indent = head.length - head.trimStart().length;
  const strip = (line: string): string =>
    indent > 0 && line.startsWith(" ".repeat(indent))
      ? line.slice(indent)
      : line;
  const patch = lines
    .slice(first, last + 1)
    .map(strip)
    .join("\n");

  return {
    status: patch.trim().length === 0 ? "empty" : "ok",
    patch,
    error: "",
  };
}
