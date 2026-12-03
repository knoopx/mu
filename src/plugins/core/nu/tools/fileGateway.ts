// The gate a file command reaches the machine through.
//
// `commands/files.ts` names what a file command needs and stops there; this file
// answers those four asks with the disk the app runs on. That split is the whole
// reason the file commands cost one seam instead of turning the commands half into a
// file browser: a command never holds a path, a folder handle or a system call, and
// a test hands in a gate of its own rather than a disk.
//
// The reach is the machine, by the person's choice for this environment: a name with
// no folder in it is read beside the folder the app runs in, and an absolute path is
// taken exactly as written. Nothing here guesses at a project root, because a guess
// is how a write lands somewhere the snippet did not name.
import { existsSync, lstatSync, readdirSync, statSync } from "node:fs";
import { appendFile, mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import {
  readTextFile,
  sizeRefusalOf,
  pathOf,
  type TextFile,
} from "../../lib/files/textFile";
import { MAX_LIST_ROWS, MAX_PATH_CHARS } from "../constants";
import type {
  FileEntry,
  FileGate,
  FileListing,
  FileRead,
  FileWrite,
} from "../commands/files";

const whyOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const readOf = (file: TextFile): FileRead => ({
  path: file.path,
  text: file.text,
  bytes: file.bytes,
  error: file.error,
});

async function read(path: string, maxBytes: number): Promise<FileRead> {
  const named = path.trim();
  if (named === "")
    return { path: "", text: "", bytes: 0, error: "no file was named" };

  const file = await readTextFile(named, MAX_PATH_CHARS, {
    noun: "file",
    maxBytes,
    tooBig: (bytes) =>
      sizeRefusalOf(
        bytes,
        maxBytes,
        "a file a snippet opens",
        "ls <folder> answers the rows a file has, and a smaller file is the one a snippet reads whole",
      ),
  });
  return readOf(file);
}

async function write(
  path: string,
  text: string,
  append: boolean,
): Promise<FileWrite> {
  const named = path.trim();
  if (named === "") return { path: "", bytes: 0, error: "no file was named" };
  const target = pathOf(named);
  try {
    await mkdir(dirname(target), { recursive: true });
    if (append) await appendFile(target, text, "utf8");
    else await writeFile(target, text, "utf8");
    const info = await stat(target);
    return { path: target, bytes: info.size, error: "" };
  } catch (error: unknown) {
    return { path: target, bytes: 0, error: whyOf(error) };
  }
}

function listing(path: string, maxRows: number): FileListing {
  const named = path.trim() === "" ? "." : path.trim();
  const target = pathOf(named);
  try {
    // What matters is the folder the path reaches, not the kind of entry the path
    // itself is: a package folder under node_modules is a link in every pnpm
    // layout, and the folder on the far side of it is a folder to list.
    if (!statSync(target).isDirectory())
      return {
        path: target,
        entries: [],
        error: `${JSON.stringify(target)} is not a folder: open reads a file`,
      };
  } catch (error: unknown) {
    // The read that follows links fails for two different absent things, and
    // each says so by itself: a name that is nothing, and a link whose far end
    // was moved away.
    let link = false;
    try {
      link = lstatSync(target).isSymbolicLink();
    } catch {
      link = false;
    }
    return {
      path: target,
      entries: [],
      error: link
        ? `${JSON.stringify(target)} is a link whose far end is not there: the folder it points at is gone`
        : `that folder is not there: ${whyOf(error)}`,
    };
  }

  const entries: FileEntry[] = [];
  try {
    for (const entry of readdirSync(target, { withFileTypes: true })) {
      if (entries.length >= maxRows) break;
      const where = join(target, entry.name);
      let bytes = 0;
      let modified = "";
      try {
        const info = statSync(where);
        bytes = info.size;
        modified = info.mtime.toISOString();
      } catch {
        // A name the folder lists and the machine will not stat — a socket, a
        // dangling link — still stands in the folder, so it keeps its row with
        // nothing said about its size.
      }
      entries.push({
        name: entry.name,
        type: entry.isDirectory() ? "folder" : "file",
        bytes,
        modified,
      });
    }
  } catch (error: unknown) {
    return {
      path: target,
      entries: [],
      error: `that folder was not read: ${whyOf(error)}`,
    };
  }
  return { path: target, entries, error: "" };
}

function holds(path: string): boolean {
  const named = path.trim();
  if (named === "") return false;
  try {
    return existsSync(pathOf(named));
  } catch {
    return false;
  }
}

/** The gate the file commands run against: the disk the app runs on. */
export const fileGate: FileGate = {
  read,
  write,
  listing: (path, maxRows) =>
    listing(path, maxRows > 0 ? maxRows : MAX_LIST_ROWS),
  holds,
};
