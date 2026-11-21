import {
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readSync,
  statSync,
  type Dirent,
} from "node:fs";
import { basename, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import {
  SESSION_FILE_SUFFIX,
  SESSION_HEADER_BYTES,
  SESSIONS_DIR_NAME,
} from "../constants";
import type { ProjectFolder } from "../types";

export const sessionsRoot = (): string =>
  join(getAgentDir(), SESSIONS_DIR_NAME);

export function decodeSessionFolder(name: string): string | null {
  const body = name.replace(/^--/, "").replace(/--$/, "");
  if (body.length === 0) return null;
  return `/${body.replace(/-/g, "/")}`;
}

function sessionCwdOf(sessionFile: string): string | null {
  let fd: number | undefined;
  try {
    fd = openSync(sessionFile, "r");
    const buffer = Buffer.alloc(SESSION_HEADER_BYTES);
    const read = readSync(fd, buffer, 0, SESSION_HEADER_BYTES, 0);
    const first = buffer.subarray(0, read).toString("utf8").split("\n")[0];
    const header = JSON.parse(first ?? "") as { cwd?: unknown };
    return typeof header.cwd === "string" && header.cwd.trim() !== ""
      ? header.cwd
      : null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {}
    }
  }
}

interface SessionFolderRead {
  dir: string;
  sessions: number;
  newest: string;
  lastUsedMs: number;
}

function readSessionFolder(dir: string): SessionFolderRead | null {
  let files: string[];
  try {
    files = readdirSync(dir).filter((file) =>
      file.endsWith(SESSION_FILE_SUFFIX),
    );
  } catch {
    return null;
  }
  if (files.length === 0) return null;
  let newest = "";
  let lastUsedMs = -1;
  for (const file of files) {
    let mtime = 0;
    try {
      mtime = statSync(join(dir, file)).mtimeMs;
    } catch {
      continue;
    }
    if (mtime > lastUsedMs) {
      lastUsedMs = mtime;
      newest = file;
    }
  }
  if (newest === "") return null;
  return { dir, sessions: files.length, newest, lastUsedMs };
}

export function projectsFromSessions(
  root: string,
  exists: (path: string) => boolean = existsSync,
): ProjectFolder[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }

  const byPath = new Map<string, ProjectFolder>();
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const dir = join(root, entry.name);
    const folder = readSessionFolder(dir);
    if (folder === null) continue;
    const path =
      sessionCwdOf(join(dir, folder.newest)) ?? decodeSessionFolder(entry.name);
    if (path === null || !exists(path)) continue;
    const seen = byPath.get(path);

    if (seen === undefined)
      byPath.set(path, {
        path,
        name: basename(path),
        sessions: folder.sessions,
        lastUsedMs: folder.lastUsedMs,
      });
    else
      byPath.set(path, {
        ...seen,
        sessions: seen.sessions + folder.sessions,
        lastUsedMs: Math.max(seen.lastUsedMs, folder.lastUsedMs),
      });
  }

  return [...byPath.values()].sort((a, b) => b.lastUsedMs - a.lastUsedMs);
}

export const scanProjectFolders = (): ProjectFolder[] =>
  projectsFromSessions(sessionsRoot());
