import { readdir, stat } from "node:fs/promises";
import type { Dirent } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fuzzyFilter } from "../../../../fuzzy";
import type { ComposerPanelRow } from "../../components/composer/Composer";
import { iconForFile } from "../files/fileIcons";

const MAX_COMPLETIONS = 200;

const URL_LIKE = /^[a-z][a-z0-9+.-]*:\/\//i;

export interface PathToken {
  token: string;

  start: number;
}

export interface PathCompletion {
  value: string;

  name: string;
  isDirectory: boolean;
}

export interface CompletionResult {
  query: string;

  text: string;

  isDirectory: boolean;
}

const isSpace = (char: string): boolean => /\s/.test(char);

function isPathToken(token: string): boolean {
  if (token.length === 0) return false;
  if (URL_LIKE.test(token)) return false;
  const bare = token.startsWith("@") ? token.slice(1) : token;
  if (bare.length === 0) return false;
  if (bare.startsWith("~")) return true;
  if (bare.startsWith("/")) return true;
  if (bare === "." || bare === "..") return true;
  if (bare.startsWith("./") || bare.startsWith("../")) return true;
  return bare.includes("/");
}

export function pathTokenOf(text: string): PathToken | null {
  let start = text.length;
  while (start > 0 && !isSpace(text[start - 1])) start--;
  const token = text.slice(start);
  return isPathToken(token) ? { token, start } : null;
}

export const isDirectoryCompletion = (value: string): boolean => value.endsWith("/");

export const stripTrailingTab = (text: string): string =>
  text.replace(/\t+$/, "");

export interface PathTarget {
  dir: string;
  prefix: string;
  head: string;
}

const homeOf = (rest: string, home: string): string =>
  rest.length === 0 ? home : resolve(home, rest);

const absoluteOf = (body: string, cwd: string, home: string): string =>
  body === "~"
    ? home
    : body.startsWith("~/")
      ? homeOf(body.slice(2), home)
      : body.startsWith("/")
        ? resolve(body)
        : resolve(cwd, body);

const headOf = (sigil: string, body: string): string => {
  const slash = body.lastIndexOf("/");
  if (slash >= 0) return `${sigil}${body.slice(0, slash + 1)}`;
  if (body === "~") return `${sigil}~/`;
  if (body === ".") return `${sigil}./`;
  if (body === "..") return `${sigil}../`;
  return sigil;
};

function targetOf(token: string, cwd: string, home: string): PathTarget | null {
  const sigil = token.startsWith("@") ? "@" : "";
  const body = token.slice(sigil.length);
  if (body.length === 0) return null;
  const head = headOf(sigil, body);
  if (body === "~") return { dir: home, prefix: "", head };
  if (body === ".") return { dir: resolve(cwd), prefix: "", head };
  if (body === "..") return { dir: resolve(cwd, ".."), prefix: "", head };
  const path = absoluteOf(body, cwd, home);
  return body.endsWith("/")
    ? { dir: path, prefix: "", head }
    : { dir: dirname(path), prefix: basename(path), head };
}

/** The folder the caret has reached into, and the letters of the name being typed. */
export function pathTargetOf(
  text: string,
  cwd: string,
  home: string = homedir(),
): PathTarget | null {
  const token = pathTokenOf(text);
  if (token === null) return null;
  return targetOf(token.token, cwd, home);
}

export interface PathEntry {
  name: string;
  isDirectory: boolean;
}

async function isDirectoryEntry(dir: string, entry: Dirent): Promise<boolean> {
  if (entry.isDirectory()) return true;
  if (entry.isSymbolicLink()) {
    try {
      return (await stat(join(dir, entry.name))).isDirectory();
    } catch {
      return false;
    }
  }
  return false;
}

const compareEntries = (a: PathEntry, b: PathEntry): number =>
  (a.isDirectory === b.isDirectory
    ? 0
    : a.isDirectory
      ? -1
      : 1) ||
  a.name.localeCompare(b.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });

async function readEntriesOf(dir: string): Promise<PathEntry[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const listed = entries
    .filter((entry) => entry.name !== "." && entry.name !== "..")
    .map(async (entry) => ({
      name: entry.name,
      isDirectory: await isDirectoryEntry(dir, entry),
    }));
  // Every symlink is asked what it points at, and all of them at once: a stat
  // is a read of the disk, and a folder of links is not read one link at a time.
  return (await Promise.all(listed)).sort(compareEntries);
}

// Listing a directory is a walk to the filesystem, with a stat of its own for
// every symlink in it, and the panel asks for it on every keystroke of a path.
// The letters change between those keystrokes and the directory does not, so one
// listing is held per directory for a moment: typing a name costs one walk, and
// a file created beside the log still shows up before the window is restarted.
//
// The walk is a read of the disk, so it is never taken while the window waits:
// it stands as a promise, the two asks that arrive while it is under way join
// it, and the panel says it is reading until it answers.
const LISTING_MS = 250;
const LISTINGS_HELD = 64;
interface Listing {
  at: number;
  entries: PathEntry[];
}
const listings = new Map<string, Listing>();
const underWay = new Map<string, Promise<PathEntry[]>>();

/**
 * The names one folder holds, read off the disk without holding the window.
 *
 * A folder that cannot be read answers nothing, as it always has.
 */
export function listDirectory(dir: string): Promise<PathEntry[]> {
  const held = listings.get(dir);
  if (held !== undefined && Date.now() - held.at < LISTING_MS)
    return Promise.resolve(held.entries);
  const walking = underWay.get(dir);
  if (walking !== undefined) return walking;
  const walk = readEntriesOf(dir).then((entries) => {
    underWay.delete(dir);
    // The held directories are the ones the person has been typing into, and a
    // session that wanders the filesystem would otherwise hold every one of them.
    if (listings.size >= LISTINGS_HELD) {
      const oldest = listings.keys().next();
      if (!oldest.done) listings.delete(oldest.value);
    }
    listings.set(dir, { at: Date.now(), entries });
    return entries;
  });
  underWay.set(dir, walk);
  return walk;
}

/** Drops every directory held, so the next listing walks the filesystem again. */
export function forgetPathListings(): void {
  listings.clear();
  underWay.clear();
}

function matchesOf(entries: PathEntry[], target: PathTarget): PathEntry[] {
  const visible = target.prefix.startsWith(".")
    ? entries
    : entries.filter((entry) => !entry.name.startsWith("."));
  if (target.prefix.length === 0) return visible;
  const prefix = target.prefix.toLowerCase();
  const starts = visible.filter((entry) =>
    entry.name.toLowerCase().startsWith(prefix),
  );
  return starts.length > 0
    ? starts
    : fuzzyFilter(visible, target.prefix, (entry) => entry.name);
}

export interface CompletionList {
  completions: PathCompletion[];
  total: number;
}

/** The names of a listing already read that the letters under the caret narrow to. */
export function completionsOf(
  entries: PathEntry[],
  target: PathTarget,
): CompletionList {
  const matches = matchesOf(entries, target);
  return {
    total: matches.length,
    completions: matches
      .slice(0, MAX_COMPLETIONS)
      .map((entry) => ({
        value: `${target.head}${entry.name}${entry.isDirectory ? "/" : ""}`,
        name: entry.name,
        isDirectory: entry.isDirectory,
      })),
  };
}

export function completionRowsOf(list: CompletionList): ComposerPanelRow[] {
  return list.completions.map((item) => ({
    kind: "option" as const,
    key: item.value,
    label: item.isDirectory ? `${item.name}/` : item.name,
    icon: item.isDirectory ? "folder" : iconForFile(item.name),
  }));
}

export async function pathCompletionRows(
  text: string,
  cwd: string,
  home?: string,
): Promise<ComposerPanelRow[]> {
  const target = pathTargetOf(text, cwd, home);
  if (target === null) return [];
  return completionRowsOf(completionsOf(await listDirectory(target.dir), target));
}

export function pathStatusText(text: string, total: number): string {
  const token = pathTokenOf(text);
  if (token === null) return "Type a path, then press Tab to complete it";
  if (total === 0) return `No path matches ${token.token}`;
  return `${total} ${total === 1 ? "path" : "paths"} match ${token.token}`;
}

export function applyCompletion(text: string, value: string): CompletionResult {
  const token = pathTokenOf(text);
  const at = token === null ? text.length : token.start;
  const query = `${text.slice(0, at)}${value}`;
  const isDirectory = isDirectoryCompletion(value);
  return {
    query,
    text: isDirectory ? query : `${query} `,
    isDirectory,
  };
}

/** How many names a folder holds, the ones it is not hiding left out. */
export function directorySummaryOf(entries: PathEntry[]): string {
  const names = entries.filter((entry) => !entry.name.startsWith(".")).length;
  return `folder · ${names} ${names === 1 ? "name" : "names"}`;
}

export async function directorySummary(
  value: string,
  cwd: string,
  home?: string,
): Promise<string | undefined> {
  if (!isDirectoryCompletion(value)) return undefined;
  const entries = await listDirectory(completionPathOf(value, cwd, home));
  return directorySummaryOf(entries);
}

export function completionPathOf(
  value: string,
  cwd: string,
  home: string = homedir(),
): string {
  const bare = value.startsWith("@") ? value.slice(1) : value;
  if (bare === "~") return home;
  if (bare.startsWith("~/")) return homeOf(bare.slice(2), home);
  return resolve(cwd, bare);
}