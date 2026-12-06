import { useCallback, useMemo } from "react";
import { deleteFile, type FileDeleteResult } from "../lib/files/deleteFile";
import { folderPaths, invalidateFileList } from "../lib/files/fileList";
import {
  openFileInDefaultApp,
  openFileInEditor,
  type FileOpenResult,
} from "../lib/files/openFile";
import { useCachedResource } from "./useCachedResource";

// One listing per folder, held across the paints that ask for it again: the
// walk reaches every folder under the cwd, so it is read once and kept.
const pathCache = new Map<string, string[]>();
const NO_PATHS: string[] = [];

export interface FileListState {
  /** The folder's own files, as paths standing under the cwd. */
  paths: readonly string[];
  loading: boolean;
  error: string | null;
  remove(path: string): FileDeleteResult;
  open(path: string): Promise<FileOpenResult>;
  edit(path: string): Promise<FileOpenResult>;
  reload(): void;
}

/**
 * The folder's files, read off the window's thread.
 *
 * The walk is a read of the disk, so it stands as a resource: the panel that
 * lists them says it is reading while the promise is under way, and nothing
 * about a keystroke waits on the filesystem.
 */
export function useFileList(cwd: string, active: boolean): FileListState {
  const { data, loading, error, invalidate } = useCachedResource<string[]>({
    cache: pathCache,
    key: cwd,
    active,
    fallback: NO_PATHS,
    load: () => folderPaths(cwd),
  });
  const reload = useCallback((): void => {
    invalidateFileList(cwd);
    invalidate();
  }, [cwd, invalidate]);
  const remove = useCallback(
    (path: string): FileDeleteResult => {
      const result = deleteFile(cwd, path);
      if (result.ok) reload();
      return result;
    },
    [cwd, reload],
  );
  const open = useCallback(
    (path: string): Promise<FileOpenResult> => openFileInDefaultApp(cwd, path),
    [cwd],
  );
  const edit = useCallback(
    (path: string): Promise<FileOpenResult> => openFileInEditor(cwd, path),
    [cwd],
  );
  // One object for one file list, as every panel hook hands its state over: a
  // fresh one on every paint wakes every panel watching it.
  return useMemo(
    () => ({ paths: data, loading, error, remove, open, edit, reload }),
    [data, loading, error, remove, open, edit, reload],
  );
}