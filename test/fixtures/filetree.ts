import { mock } from "bun:test";
import type { Dirent } from "node:fs";
import * as disk from "node:fs";

const REAL_DISK = { ...disk };

export const FILETREE_CWD = "/mu/staged/filetree";

export interface StagedEntry {
  name: string;
  directory?: boolean;
}

export const FILETREE_LISTINGS: Record<string, readonly StagedEntry[]> = {
  [FILETREE_CWD]: [
    { name: "LICENSE" },
    { name: "README.md" },
    { name: "assets", directory: true },
    { name: "docs", directory: true },
    { name: "package.json" },
    { name: "src", directory: true },
  ],
  [`${FILETREE_CWD}/assets`]: [{ name: "logo.svg" }, { name: "screen.png" }],
  [`${FILETREE_CWD}/docs`]: [{ name: "guide.md" }],
  [`${FILETREE_CWD}/src`]: [
    { name: "app.tsx" },
    { name: "lib", directory: true },
  ],
  [`${FILETREE_CWD}/src/lib`]: [{ name: "engine.ts" }],
};

export const PATHTREE_CWD = "/mu/staged/paths";

export const PATHTREE_LISTINGS: Record<string, readonly StagedEntry[]> = {
  [PATHTREE_CWD]: [{ name: "src", directory: true }],
  [`${PATHTREE_CWD}/src`]: [{ name: "plugins", directory: true }],
  [`${PATHTREE_CWD}/src/plugins`]: [{ name: "core", directory: true }],
  [`${PATHTREE_CWD}/src/plugins/core`]: [{ name: "lib", directory: true }],
  [`${PATHTREE_CWD}/src/plugins/core/lib`]: [
    { name: "agent", directory: true },
    { name: "composer", directory: true },
    { name: "session", directory: true },
    { name: "utils", directory: true },
  ],
  [`${PATHTREE_CWD}/src/plugins/core/lib/agent`]: [
    { name: "index.ts" },
    { name: "turn.ts" },
  ],
  [`${PATHTREE_CWD}/src/plugins/core/lib/composer`]: [{ name: "mode.ts" }],
  [`${PATHTREE_CWD}/src/plugins/core/lib/session`]: [
    { name: "chatSession.ts" },
  ],
  [`${PATHTREE_CWD}/src/plugins/core/lib/utils`]: [{ name: "time.ts" }],
};

export const FILETREE_ABSENT = [
  "Rust",
  "JavaScript",
  "Data",
  "Audio & video",
] as const;

const LISTINGS = new Map<string, readonly StagedEntry[]>();

function entryOf(staged: StagedEntry): Dirent {
  const directory = staged.directory === true;
  return {
    name: staged.name,
    parentPath: "",
    path: "",
    isFile: () => !directory,
    isDirectory: () => directory,
    isSymbolicLink: () => false,
    isBlockDevice: () => false,
    isCharacterDevice: () => false,
    isFIFO: () => false,
    isSocket: () => false,
  } as Dirent;
}

function stagedReaddirSync(path: unknown, options?: unknown): unknown {
  const folder = String(path);
  const held = LISTINGS.get(folder) ?? [];
  if (
    options !== null &&
    typeof options === "object" &&
    (options as { withFileTypes?: boolean }).withFileTypes === true
  )
    return held.map(entryOf);
  return held.map((entry) => entry.name);
}

export const SOURCETREE_CWD = "/mu/staged/symbols";

const SOURCES = new Map<string, string>();
const SOURCE_DIRS = new Set<string>();
const SOURCE_LISTINGS = new Map<string, StagedEntry[]>();
const STAGED_ROOTS: string[] = [];

/**
 * A path belongs to the staged project when a staged folder sits on it. Inside
 * that folder the fixture answers alone; outside it, the machine's own files
 * and programs are still there to find.
 */
function underStagedRoot(full: string): boolean {
  for (const root of STAGED_ROOTS)
    if (full === root || full.startsWith(`${root}/`)) return true;
  return false;
}

function stagedReadFileSync(path: unknown, options?: unknown): unknown {
  const full = String(path);
  const text = SOURCES.get(full);
  if (text === undefined)
    return (REAL_DISK.readFileSync as (...args: unknown[]) => unknown)(
      full,
      options as never,
    );
  const encoding =
    typeof options === "string"
      ? options
      : (options as { encoding?: string })?.encoding;
  return encoding === undefined ? Buffer.from(text) : text;
}

// The file preview opens a path and pulls bytes from the open file, so the
// staged tree answers that path too: an open staged file gets a marker number,
// and a read on that marker fills the caller's buffer with the staged text.
const OPEN_STAGED = new Map<number, string>();
let stagedMark = -1_000_000;

export function stagedOpenSync(path: unknown, flags?: unknown): number {
  const full = String(path);
  const text = SOURCES.get(full);
  if (text === undefined)
    return (REAL_DISK.openSync as (...args: unknown[]) => unknown)(
      full,
      flags as never,
    ) as number;
  stagedMark -= 1;
  OPEN_STAGED.set(stagedMark, text);
  return stagedMark;
}

export function stagedReadSync(
  fd: unknown,
  buffer: unknown,
  offset: number,
  length: number,
  position: unknown,
): number {
  const held = typeof fd === "number" ? OPEN_STAGED.get(fd) : undefined;
  if (held === undefined)
    return (REAL_DISK.readSync as (...args: unknown[]) => unknown)(
      fd as never,
      buffer as never,
      offset,
      length,
      position as never,
    ) as number;

  const bytes = Buffer.from(held);
  const from = typeof position === "number" ? position : 0;
  const cut = bytes.subarray(from, from + length);
  if (Buffer.isBuffer(buffer)) cut.copy(buffer, offset);
  else (buffer as Uint8Array).set(cut, offset);
  return cut.length;
}

export function stagedCloseSync(fd: unknown): void {
  if (typeof fd === "number" && OPEN_STAGED.delete(fd)) return;
  (REAL_DISK.closeSync as (...args: unknown[]) => unknown)(fd as never);
}

function stagedStatSync(path: unknown): unknown {
  const full = String(path);
  const text = SOURCES.get(full);
  if (text !== undefined)
    return {
      mtimeMs: 0,
      size: Buffer.byteLength(text),
      isFile: () => true,
      isDirectory: () => false,
    };
  if (SOURCE_DIRS.has(full))
    return {
      mtimeMs: 0,
      size: 0,
      isFile: () => false,
      isDirectory: () => true,
    };
  return (REAL_DISK.statSync as (...args: unknown[]) => unknown)(full);
}

function stagedExistsSync(path: unknown): boolean {
  const full = String(path);
  if (SOURCES.has(full) || SOURCE_DIRS.has(full)) return true;
  // Inside the staged folder the fixture answers alone. Outside it the
  // machine's own files and programs are still there to find.
  if (underStagedRoot(full)) return false;
  return (REAL_DISK.existsSync as (asked: string) => boolean)(full);
}

function stagedTreeReaddirSync(path: unknown, options?: unknown): unknown {
  const folder = String(path);
  const held = SOURCE_LISTINGS.get(folder);
  if (held === undefined)
    return (REAL_DISK.readdirSync as (...args: unknown[]) => unknown)(
      folder,
      options as never,
    );
  if (
    options !== null &&
    typeof options === "object" &&
    (options as { withFileTypes?: boolean }).withFileTypes === true
  )
    return held.map(entryOf);
  return held.map((entry) => entry.name);
}

export function stubSourceTree(
  files: Record<string, string>,
  root: string = SOURCETREE_CWD,
): string {
  SOURCES.clear();
  SOURCE_DIRS.clear();
  SOURCE_LISTINGS.clear();
  STAGED_ROOTS.length = 0;
  STAGED_ROOTS.push(root);

  for (const [name, text] of Object.entries(files)) {
    const full = `${root}/${name}`;
    SOURCES.set(full, text);

    const parts = name.split("/");
    let at = root;
    SOURCE_DIRS.add(at);
    for (const part of parts.slice(0, -1)) {
      at = `${at}/${part}`;
      SOURCE_DIRS.add(at);
    }

    const folder = full.slice(0, full.lastIndexOf("/"));
    const held = SOURCE_LISTINGS.get(folder) ?? [];
    held.push({ name: parts[parts.length - 1] ?? full });
    SOURCE_LISTINGS.set(folder, held);
  }

  for (const folder of SOURCE_DIRS) {
    const held = SOURCE_LISTINGS.get(folder) ?? [];
    for (const child of SOURCE_DIRS)
      if (
        child !== folder &&
        child.slice(0, folder.length + 1) === `${folder}/` &&
        child.lastIndexOf("/") === folder.length
      )
        held.push({ name: child.slice(folder.length + 1), directory: true });
    SOURCE_LISTINGS.set(folder, held);
  }

  mock.module("node:fs", () => ({
    ...REAL_DISK,
    readdirSync: stagedTreeReaddirSync as typeof disk.readdirSync,
    readFileSync: stagedReadFileSync as typeof disk.readFileSync,
    statSync: stagedStatSync as typeof disk.statSync,
    existsSync: stagedExistsSync as typeof disk.existsSync,
    openSync: stagedOpenSync as typeof disk.openSync,
    readSync: stagedReadSync as typeof disk.readSync,
    closeSync: stagedCloseSync as typeof disk.closeSync,
  }));

  return root;
}

export function stubFileTree(
  listings: Record<string, readonly StagedEntry[]> = {
    ...FILETREE_LISTINGS,
    ...PATHTREE_LISTINGS,
  },
): void {
  for (const [folder, held] of Object.entries(listings))
    LISTINGS.set(folder, held);
  mock.module("node:fs", () => ({
    ...REAL_DISK,
    readdirSync: stagedReaddirSync as typeof disk.readdirSync,
  }));
}
