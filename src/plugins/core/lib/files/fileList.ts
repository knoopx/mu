import { FileCompletionProvider } from "../../../../autocomplete";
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

const folderFigures = new Map<string, FileFolderFigures>();

function fileProvider(cwd: string): FileCompletionProvider {
  const cached = fileProviders.get(cwd);
  if (cached !== undefined) return cached;
  const provider = new FileCompletionProvider(cwd);
  fileProviders.set(cwd, provider);
  return provider;
}

export function invalidateFileList(cwd: string): void {
  fileProviders.delete(cwd);
  folderFigures.delete(cwd);
}

export function fileFolderFigures(cwd: string): FileFolderFigures {
  const cached = folderFigures.get(cwd);
  if (cached !== undefined) return cached;
  const paths = fileProvider(cwd).paths();
  const figures: FileFolderFigures = {
    total: paths.length,
    counts: fileFilterCounts(paths),
  };
  folderFigures.set(cwd, figures);
  return figures;
}

export function fileRows(
  cwd: string,
  filter: string,
  query: string,
  limit = FILE_ROWS_CAP,
): ComposerPanelRow[] {
  return fileProvider(cwd)
    .suggest(
      query,
      filter === ALL_FILES
        ? undefined
        : (path: string) => matchesFileFilter(path, filter),
    )
    .slice(0, limit)
    .map((item) => ({
      kind: "option" as const,
      key: item.value,
      label: item.value,
      icon: iconForFile(item.value),
    }));
}
