import type { IconName } from "adwaita-gpuix";
import { EXTENSION_LANGUAGES } from "../languages/source";
import type { SourceLanguage } from "../languages/languages";
import { extensionOf } from "./extension";

export const ALL_FILES = "all";

export interface FileFilter {
  id: string;

  label: string;

  icon: IconName;

  extensions: readonly string[];

  names?: readonly string[];
}

export interface FileFilterCount extends FileFilter {
  count: number;
}

export interface FileFilterRow {
  id: string;
  label: string;
  icon: IconName;
  count: number;
}

const forLanguages = (...languages: SourceLanguage[]): string[] =>
  Object.entries(EXTENSION_LANGUAGES)
    .filter(([, language]) => languages.includes(language))
    .map(([extension]) => extension.slice(1));

const everySourceExtension = (): string[] =>
  forLanguages(
    ...([
      ...new Set(Object.values(EXTENSION_LANGUAGES)),
    ].sort() as SourceLanguage[]),
  );

export const FILE_FILTERS: readonly FileFilter[] = [
  {
    id: "docs",
    label: "Documentation",
    icon: "article",
    extensions: [
      "md",
      "markdown",
      "mdx",
      "rst",
      "adoc",
      "txt",
      "text",
      "rtf",
      "log",
      "pdf",
      "epub",
      "doc",
      "docx",
      "odt",
    ],
    names: [
      "readme",
      "changelog",
      "license",
      "copying",
      "notice",
      "todo",
      "contributing",
      "authors",
    ],
  },
  {
    id: "source",
    label: "Source code",
    icon: "code",
    extensions: everySourceExtension(),
  },
  {
    id: "javascript",
    label: "JavaScript",
    icon: "javascript",
    extensions: forLanguages("javascript"),
  },
  {
    id: "typescript",
    label: "TypeScript",
    icon: "code",
    extensions: forLanguages("typescript", "tsx"),
  },
  { id: "rust", label: "Rust", icon: "code", extensions: forLanguages("rust") },
  { id: "go", label: "Go", icon: "code", extensions: forLanguages("go") },
  {
    id: "python",
    label: "Python",
    icon: "science",
    extensions: forLanguages("python"),
  },
  {
    id: "shell",
    label: "Shell",
    icon: "terminal",
    extensions: forLanguages("bash", "powershell"),
  },
  {
    id: "styles",
    label: "Styles",
    icon: "css",
    extensions: [...forLanguages("css"), "scss", "sass", "less"],
  },
  {
    id: "config",
    label: "Configuration",
    icon: "settingsApplications",
    extensions: [
      "json",
      "jsonc",
      "json5",
      "yaml",
      "yml",
      "toml",
      "ini",
      "cfg",
      "conf",
      "properties",
      "env",
      "lock",
    ],
  },
  {
    id: "data",
    label: "Data",
    icon: "table",
    extensions: [
      "jsonl",
      "ndjson",
      "csv",
      "tsv",
      "xls",
      "xlsx",
      "parquet",
      "db",
      "sqlite",
      "sqlite3",
    ],
  },
  {
    id: "images",
    label: "Images",
    icon: "image",
    extensions: [
      "png",
      "jpg",
      "jpeg",
      "gif",
      "webp",
      "bmp",
      "ico",
      "tiff",
      "avif",
      "svg",
    ],
  },
  {
    id: "media",
    label: "Audio & video",
    icon: "movie",
    extensions: [
      "mp3",
      "wav",
      "flac",
      "ogg",
      "m4a",
      "mp4",
      "webm",
      "mov",
      "mkv",
    ],
  },
  {
    id: "archives",
    label: "Archives",
    icon: "folderZip",
    extensions: ["zip", "tar", "gz", "tgz", "bz2", "xz", "7z", "jar"],
  },
  {
    id: "binaries",
    label: "Binaries",
    icon: "storage",
    extensions: ["so", "dylib", "dll", "exe", "bin", "wasm", "node"],
  },
];

export const allFilesRow = (count: number): FileFilterRow => ({
  id: ALL_FILES,
  label: "All files",
  icon: "list",
  count,
});

const byExtension = new Map<string, string[]>();
const byName = new Map<string, string[]>();

const addTo = (index: Map<string, string[]>, key: string, id: string): void => {
  const ids = index.get(key);
  if (ids === undefined) index.set(key, [id]);
  else if (!ids.includes(id)) ids.push(id);
};

for (const filter of FILE_FILTERS) {
  for (const extension of filter.extensions)
    addTo(byExtension, extension, filter.id);
  for (const name of filter.names ?? []) addTo(byName, name, filter.id);
}

const baseNameOf = (path: string): string =>
  path.slice(path.lastIndexOf("/") + 1).toLowerCase();

export function fileFilterIdsOf(path: string): readonly string[] {
  const byNameMatch = byName.get(baseNameOf(path));
  const byExtensionMatch = byExtension.get(extensionOf(path));
  if (byNameMatch === undefined) return byExtensionMatch ?? [];
  if (byExtensionMatch === undefined) return byNameMatch;
  return [...new Set([...byNameMatch, ...byExtensionMatch])];
}

export const matchesFileFilter = (path: string, id: string): boolean =>
  id === ALL_FILES || fileFilterIdsOf(path).includes(id);

export const filterPaths = (
  paths: readonly string[],
  id: string,
): readonly string[] =>
  id === ALL_FILES
    ? [...paths]
    : paths.filter((path) => matchesFileFilter(path, id));

export function fileFilterCounts(paths: readonly string[]): FileFilterCount[] {
  const counts = new Map<string, number>();
  for (const path of paths)
    for (const id of fileFilterIdsOf(path))
      counts.set(id, (counts.get(id) ?? 0) + 1);
  return FILE_FILTERS.filter((filter) => (counts.get(filter.id) ?? 0) > 0)
    .map((filter) => ({ ...filter, count: counts.get(filter.id) ?? 0 }))
    .sort((a, b) => b.count - a.count);
}

export const fileFilterOf = (id: string): FileFilter | null =>
  FILE_FILTERS.find((filter) => filter.id === id) ?? null;

export const fileFilterNoun = (id: string): string =>
  fileFilterOf(id)?.label.toLowerCase() ?? "files";

export const fileFilterLabel = (id: string): string | null =>
  fileFilterOf(id)?.label ?? null;

export const filterCountOf = (
  counts: readonly FileFilterCount[],
  id: string,
  total: number,
): number =>
  id === ALL_FILES ? total : (counts.find((row) => row.id === id)?.count ?? 0);

export function fileFilterRows(
  counts: readonly FileFilterCount[],
  total: number,
  query: string,
): FileFilterRow[] {
  const typed = query.trim().toLowerCase();
  const matching = counts.filter(
    (filter) =>
      typed.length === 0 ||
      filter.label.toLowerCase().includes(typed) ||
      filter.extensions.includes(typed),
  );
  const rows: FileFilterRow[] = typed.length === 0 ? [allFilesRow(total)] : [];
  for (const filter of matching)
    rows.push({
      id: filter.id,
      label: filter.label,
      icon: filter.icon,
      count: filter.count,
    });
  return rows;
}
