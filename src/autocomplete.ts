import { readdirSync, type Dirent } from "node:fs";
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
  suggest(context: string): AutocompleteItem[];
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

export class FileCompletionProvider implements AutocompleteProvider {
  private readonly basePath: string;
  private entries: string[] | null = null;

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  private loadEntries(): string[] {
    if (this.entries !== null) return this.entries;
    const files: string[] = [];
    const walk = (dir: string, prefix: string, depth: number): void => {
      if (depth > MAX_WALK_DEPTH || files.length >= MAX_WALK_ENTRIES) return;
      let entries: Dirent[];
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (files.length >= MAX_WALK_ENTRIES) return;
        const path = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
        if (entry.isDirectory()) {
          if (IGNORED_DIRS.has(entry.name)) continue;
          walk(join(dir, entry.name), path, depth + 1);
        } else if (entry.isFile()) {
          files.push(path);
        }
      }
    };
    walk(this.basePath, "", 0);
    this.entries = files.sort((a, b) => a.localeCompare(b));
    return this.entries;
  }

  paths(): string[] {
    return this.loadEntries();
  }

  suggest(
    context: string,
    keep?: (path: string) => boolean,
  ): AutocompleteItem[] {
    const prefixMatch = context.match(/^(@|~\/|\.\.\/|\.\/)/);
    const prefix = prefixMatch ? prefixMatch[0] : "";
    const query = context.slice(prefix.length);
    const entries =
      keep === undefined
        ? this.loadEntries()
        : this.loadEntries().filter((entry) => keep(entry));
    return fuzzyFilter(entries, query, (entry) => entry).map((entry) => ({
      value: prefix + entry,
      label: entry,
    }));
  }
}
