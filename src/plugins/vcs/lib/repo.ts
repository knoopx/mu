import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import {
  BOOKMARK_LIST_ARGS,
  changedFiles,
  parseBookmarkList,
  runCli,
  sanitizeDescription,
  type CliResult,
} from "adwaita-gpuix";
import { type Bookmark, type Change, type FileChange } from "adwaita-gpuix";
import { SHORT_CHANGE_ID, SHORT_OP_ID } from "../constants";

const pExecFile = promisify(execFile);

const VCS = "jj";
const HUNK = "jj-hunk";

const DEFAULT_CHANGE_REVSET = "ancestors(@, 50) ~ root()";

export type { CliResult };

let workspaceRoot: string | null = null;

export function findWorkspaceRoot(cwd?: string): string {
  if (workspaceRoot !== null) return workspaceRoot;
  const start = cwd ?? process.cwd();
  let dir = start;
  for (;;) {
    if (existsSync(join(dir, ".jj"))) {
      workspaceRoot = dir;
      return workspaceRoot;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      workspaceRoot = start;
      return workspaceRoot;
    }
    dir = parent;
  }
}

async function run(
  binary: string,
  args: string[],
  cwd?: string,
): Promise<CliResult> {
  return runCli(binary, args, cwd ?? findWorkspaceRoot());
}

export async function vcs(args: string[], cwd?: string): Promise<CliResult> {
  return run(VCS, args, cwd);
}

export async function vcsHunk(
  args: string[],
  cwd?: string,
): Promise<CliResult> {
  return run(HUNK, args, cwd);
}

async function vcsOk(args: string[], cwd?: string): Promise<string> {
  const res = await vcs(args, cwd);
  if (res.code !== 0)
    throw new Error(res.stderr.trim() || `${VCS} ${args.join(" ")} failed`);
  return res.stdout;
}

async function vcsQuiet(args: string[], cwd?: string): Promise<string | null> {
  const res = await vcs(args, cwd);
  return res.code !== 0 ? null : res.stdout;
}

export function failMessage(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const first =
    text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .pop() ?? "";
  return first.length > 0 ? first : "Operation failed";
}

const CHANGES_TEMPLATE =
  'change_id ++ "\\t" ++ commit_id ++ "\\t" ++ author.name() ++ "\\t" ++ ' +
  'author.timestamp().format("%Y-%m-%d %H:%M") ++ "\\t" ++ ' +
  'coalesce(immutable, false) ++ "\\t" ++ description.first_line() ++ ' +
  '"\\t" ++ empty ++ "\\t" ++ conflict ++ "\\t" ++ ' +
  'parents.map(|p| p.commit_id()).join(",") ++ "\\n"';

export async function loadChanges(revsetStr: string): Promise<Change[]> {
  const revset =
    revsetStr.trim().length > 0 ? revsetStr : DEFAULT_CHANGE_REVSET;
  const out = await vcsOk([
    "log",
    "-r",
    revset,
    "--no-graph",
    "--color",
    "never",
    "-T",
    CHANGES_TEMPLATE,
  ]);
  const changes: Change[] = [];
  for (const line of out.split("\n")) {
    if (line.trim().length === 0) continue;
    const parts = line.split("\t");
    if (parts.length < 9) continue;
    const [
      change_id,
      commit_id,
      author,
      timestamp,
      immutable,
      desc,
      empty,
      has_conflicts,
      parentsRaw,
    ] = parts;
    changes.push({
      change_id: change_id ?? "",
      commit_id: commit_id ?? "",
      description: sanitizeDescription(desc ?? ""),
      author: (author ?? "").trim(),
      timestamp: timestamp ?? "",
      immutable: immutable === "true",
      empty: empty === "true",
      has_conflicts: has_conflicts === "true",
      parents: (parentsRaw ?? "")
        .split(",")
        .filter((p) => p.length > 0 && !/^0+$/.test(p)),
    });
  }
  return changes;
}

export async function getCurrentChangeId(): Promise<string | null> {
  const out = await vcsQuiet([
    "log",
    "-r",
    "@",
    "--no-graph",
    "--color",
    "never",
    "-T",
    'change_id ++ coalesce(if(divergent, "/" ++ stringify(change_offset)), "")',
  ]);
  const id = out?.trim() ?? "";
  return id.length > 0 ? id : null;
}

export async function listBookmarks(): Promise<Bookmark[]> {
  return parseBookmarkList(await vcsOk([...BOOKMARK_LIST_ARGS]));
}

interface BookmarkRow {
  name: string;
  present: boolean;
}

const BOOKMARK_ROW_TEMPLATE = 'name ++ "\\t" ++ present ++ "\\n"';

// The rows arrive through the async CLI and never through a blocking spawn:
// the thread that asks the repo which bookmark it stands on is the thread that
// draws the log, and a spawn on it is a window that stops answering.
async function bookmarkRows(
  extraArgs: string[],
  cwd?: string,
): Promise<BookmarkRow[]> {
  const out = await run(
    VCS,
    [...BOOKMARK_LIST_ARGS, ...extraArgs, "-T", BOOKMARK_ROW_TEMPLATE],
    cwd,
  );
  if (out.code !== 0) return [];
  return out.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const [name, present] = line.split("\t");
      return {
        name: (name ?? "").trim(),
        present: (present ?? "true").trim() !== "false",
      };
    })
    .filter((row) => row.name.length > 0);
}

const pickBookmark = (rows: BookmarkRow[]): string | null => {
  const row = rows.find((r) => r.present) ?? rows[0];
  return row === undefined ? null : row.name;
};

export async function currentBookmark(cwd?: string): Promise<string | null> {
  const atHead = pickBookmark(await bookmarkRows(["-r", "@"], cwd));
  return atHead ?? pickBookmark(await bookmarkRows([], cwd));
}

export function bookmarkNamesFor(
  bookmarks: Bookmark[],
  changeId: string,
): string[] {
  return Array.from(
    new Set(
      bookmarks.filter((b) => b.change_id === changeId).map((b) => b.name),
    ),
  );
}

const filesCache = new Map<string, FileChange[]>();
const patchCache = new Map<string, string>();
const blobCache = new Map<string, Uint8Array | null>();

const MAX_BLOB_BYTES = 8 * 1024 * 1024;
async function cacheKey(changeId: string): Promise<string> {
  const head =
    (await vcsQuiet([
      "operation",
      "log",
      "-n",
      "1",
      "--no-graph",
      "--color",
      "never",
      "-T",
      'id ++ "\\n"',
    ])) ?? "";
  return `${changeId}:${head.trim()}`;
}

export async function loadChangedFiles(
  changeId: string,
): Promise<FileChange[]> {
  const key = await cacheKey(changeId);
  const cached = filesCache.get(key);
  if (cached !== undefined) return cached;

  const files = await changedFiles(
    changeId,
    async (args) => (await vcs(["diff", "--git", ...args])).stdout,
  );
  filesCache.set(key, files);
  return files;
}

export async function getRawDiff(
  changeId: string,
  filePath?: string,
): Promise<string> {
  const key = `${await cacheKey(changeId)}${filePath === undefined ? "" : `:${filePath}`}`;
  const cached = patchCache.get(key);
  if (cached !== undefined) return cached;
  const args = ["diff", "--git", "-r", changeId];
  if (filePath !== undefined) args.push(filePath);
  const out = (await vcs(args)).stdout;
  patchCache.set(key, out);
  return out;
}

export async function loadFileBytes(
  changeId: string,
  filePath: string,
  at: "change" | "parent",
): Promise<Uint8Array | null> {
  const revision = at === "change" ? changeId : await parentChangeId(changeId);
  if (revision === null) return null;

  const key = `${await cacheKey(changeId)}:${revision}:${filePath}`;
  const cached = blobCache.get(key);
  if (cached !== undefined) return cached;

  let bytes: Uint8Array | null = null;
  try {
    const { stdout } = await pExecFile(
      VCS,
      ["file", "show", "-r", revision, filePath],
      {
        cwd: findWorkspaceRoot(),
        maxBuffer: MAX_BLOB_BYTES,
        encoding: "buffer",
      },
    );
    if (stdout.length > 0 && stdout.length <= MAX_BLOB_BYTES) bytes = stdout;
  } catch {
    bytes = null;
  }
  blobCache.set(key, bytes);
  return bytes;
}

export interface WriteOutcome {
  message: string;
  cursor?: string;
}

export async function newChange(changeId: string): Promise<WriteOutcome> {
  await vcsOk(["new", changeId]);
  return { message: `Created new change on ${changeId.slice(0, 8)}` };
}

export async function editChange(changeId: string): Promise<WriteOutcome> {
  await vcsOk(["edit", changeId]);
  return { message: `Set working copy to ${changeId.slice(0, 8)}` };
}

export async function abandonChange(changeId: string): Promise<WriteOutcome> {
  await vcsOk(["abandon", changeId]);
  return { message: `Abandoned change ${changeId.slice(0, 8)}` };
}

export async function splitFileChange(
  changeId: string,
  filePath: string,
): Promise<WriteOutcome> {
  const message = `Moved ${filePath} from change ${changeId.slice(0, SHORT_CHANGE_ID)} to a new change`;
  await vcsOk([
    "split",
    "-m",
    message,
    "-r",
    changeId,
    "--insert-after",
    changeId,
    filePath,
  ]);
  return { message };
}

async function parentChangeId(changeId: string): Promise<string | null> {
  const out = await vcsQuiet([
    "log",
    "-r",
    changeId,
    "--no-graph",
    "--color",
    "never",
    "-T",
    'parents.map(|p| p.change_id()).join(",")',
  ]);
  const first = out?.split(",")[0]?.trim();
  return first !== undefined && first.length > 0 ? first : null;
}

export async function squashChange(changeId: string): Promise<WriteOutcome> {
  const parent = await parentChangeId(changeId);
  if (parent === null) throw new Error("Cannot squash root change (no parent)");
  await vcsOk(["squash", "-u", "-r", changeId]);
  return {
    message: `Squashed into ${parent.slice(0, SHORT_CHANGE_ID)}`,
    cursor: parent,
  };
}

export async function revertChange(changeId: string): Promise<WriteOutcome> {
  await vcsOk(["revert", changeId]);
  return { message: `Reverted change ${changeId.slice(0, 8)}` };
}

export async function undoOperation(): Promise<WriteOutcome> {
  await vcsOk(["undo"]);
  return { message: "Undid the last operation" };
}

export async function redoOperation(): Promise<WriteOutcome> {
  await vcsOk(["redo"]);
  return { message: "Redid the last undone operation" };
}

export async function restoreOperation(opId: string): Promise<WriteOutcome> {
  await vcsOk(["op", "restore", opId]);
  return { message: `Restored to operation ${opId.slice(0, SHORT_OP_ID)}` };
}

export async function restoreFile(
  changeId: string,
  filePath: string,
): Promise<WriteOutcome> {
  await vcsOk(["restore", "--changes-in", changeId, filePath]);
  return { message: `Discarded changes in '${filePath}'` };
}

export async function setBookmarkToChange(
  bookmarkName: string,
  changeId: string,
): Promise<WriteOutcome> {
  const name = bookmarkName.split("@")[0]?.trim() ?? "";
  if (name.length === 0) throw new Error("Bookmark name is required");
  await vcsOk(["bookmark", "set", "--allow-backwards", name, "-r", changeId]);
  return { message: `Set bookmark '${name}' to ${changeId.slice(0, 8)}` };
}

export async function forgetBookmark(
  bookmarkRef: string,
): Promise<WriteOutcome> {
  const name = bookmarkRef.split("@")[0]?.trim() ?? "";
  if (name.length === 0) return { message: "" };
  await vcsOk(["bookmark", "forget", "--include-remotes", name]);
  return { message: `Forgot bookmark '${name}'` };
}

export async function pushBookmarks(names: string[]): Promise<WriteOutcome> {
  for (const name of names) await vcsOk(["git", "push", "-b", name]);
  return { message: `Pushed ${names.length} bookmark(s)` };
}
