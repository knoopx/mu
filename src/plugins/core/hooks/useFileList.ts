import { useCallback, useState } from "react";
import { deleteFile, type FileDeleteResult } from "../lib/files/deleteFile";
import { invalidateFileList } from "../lib/files/fileList";
import {
  openFileInDefaultApp,
  openFileInEditor,
  type FileOpenResult,
} from "../lib/files/openFile";

export interface FileListState {
  remove(path: string): FileDeleteResult;

  open(path: string): Promise<FileOpenResult>;

  edit(path: string): Promise<FileOpenResult>;

  reload(): void;
}

export function useFileList(cwd: string): FileListState {
  const [, repaint] = useState(0);

  const reload = useCallback((): void => {
    invalidateFileList(cwd);
    repaint((n) => n + 1);
  }, [cwd]);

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

  return { remove, open, edit, reload };
}
