import {
  completeEntries,
  FileCompletionProvider,
} from "../../../../autocomplete";
import type { ComposerPanelRow } from "../../components/composer/Composer";
import {
  ALL_FILES,
  fileFilterCounts,
  matchesFileFilter,
  type FileFilterCount,
} from "./filters";
import { iconForFile } from "./fileIcons";

const FILE_ROWS_CAP = 200;
const fileProviders = new Map<string, FileCompletionProvider>();

export interface FileFolderFigures {
  total: number;
  counts: readonly FileFilterCount[];
}

function fileProvider(cwd: string): FileCompletionProvider {
  const cached = fileProviders.get(cwd);
  if (cached !== undefined) return cached;
  const provider = new FileCompletionProvider(cwd);
  fileProviders.set(cwd, provider);
  return provider;
}

export function invalidateFileList(cwd: string): void {
  fileProviders.delete(cwd);
}

/**
 * The folder's own files, as paths standing under it.
 *
 * The walk reaches every folder under the cwd, so it is a read of the disk and
 * not a figure over what is already held: it is handed out as a promise, and
 * the walk under way is the one every ask joins.
 */
export function folderPaths(cwd: string): Promise<string[]> {
  return fileProvider(cwd).paths();
}

/** What the filters say about a listing already read: the whole, and the count of each kind. */
export function folderFiguresOf(
  paths: readonly string[],
): FileFolderFigures {
  return { total: paths.length, counts: fileFilterCounts(paths) };
}

/** The rows a listing already read gives, narrowed by the filter and the query. */
export function fileRowsFrom(
  paths: readonly string[],
  filter: string,
  query: string,
  limit: number = FILE_ROWS_CAP,
): ComposerPanelRow[] {
  return completeEntries(
    paths,
    query,
    filter === ALL_FILES ? undefined : (path: string) => matchesFileFilter(path, filter),
  )
    .slice(0, limit)
    .map((item) => ({
      kind: "option" as const,
      key: item.value,
      label: item.value,
      icon: iconForFile(item.value),
    }));
}