import { readdir } from "node:fs/promises";
import type { Dirent } from "node:fs";
import { join } from "node:path";
import type { IconName } from "adwaita-gpuix";
import { fuzzyFilter } from "./fuzzy";

export interface AutocompleteItem {
  value: string;
  label: string;
  description?: string;
  icon?: IconName;
  submit?: boolean;
}
export interface AutocompleteProvider {
  /** The names under `context`, as the folder itself answers them. */
  suggest(context: string): Promise<AutocompleteItem[]>;
}

const MAX_WALK_DEPTH = 12;
const MAX_WALK_ENTRIES = 20000;
const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".jj",
  ".hg",
  ".svn",
  ".cache",
  ".venv",
  "venv",
  ".fallow",
  ".next",
  ".nuxt",
  ".turbo",
  ".parcel-cache",
  ".gradle",
  ".idea",
  ".terraform",
  "__pycache__",
  "dist",
  "build",
  "target",
  "out",
]);

/** The names the matching is asked over: one place, so the walk and the filter read the same list. */
export function completeEntries(
  entries: readonly string[],
  context: string,
  keep?: (path: string) => boolean,
): AutocompleteItem[] {
  const prefixMatch = context.match(/^(@|~\/|\.\.\/|\.\/)/);
  const prefix = prefixMatch ? prefixMatch[0] : "";
  const query = context.slice(prefix.length);
  const visible: string[] =
    keep === undefined
      ? [...entries]
      : entries.filter((entry) => keep(entry));
  return fuzzyFilter(visible, query, (entry) => entry).map((entry) => ({
    value: prefix + entry,
    label: entry,
  }));
}

export class FileCompletionProvider implements AutocompleteProvider {
  private readonly basePath: string;
  /**
   * The walk under way, and the names it answered with. A panel asks on every
   * keystroke, and two asks that arrived while the first was still reading the
   * disk are one walk between them — never the same folder read twice.
   */
  private held: Promise<string[]> | null = null;

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  private async walk(
    dir: string,
    prefix: string,
    depth: number,
    files: string[],
  ): Promise<void> {
    if (depth > MAX_WALK_DEPTH || files.length >= MAX_WALK_ENTRIES) return;
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= MAX_WALK_ENTRIES) return;
      const path = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        // Every folder is one read of its own, and an await between them: the
        // walk of a big project hands the window back to itself all the way down.
        await this.walk(join(dir, entry.name), path, depth + 1, files);
      } else if (entry.isFile()) {
        files.push(path);
      }
    }
  }

  private loadEntries(): Promise<string[]> {
    const held = this.held;
    if (held !== null) return held;
    const walk = (async (): Promise<string[]> => {
      const files: string[] = [];
      await this.walk(this.basePath, "", 0, files);
      return files.sort((a, b) => a.localeCompare(b));
    })();
    this.held = walk;
    return walk;
  }

  paths(): Promise<string[]> {
    return this.loadEntries();
  }

  async suggest(
    context: string,
    keep?: (path: string) => boolean,
  ): Promise<AutocompleteItem[]> {
    const entries = await this.loadEntries();
    return completeEntries(entries, context, keep);
  }
}