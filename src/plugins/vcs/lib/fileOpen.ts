import { type ToastFn } from "adwaita-gpuix";
import {
  openFileInDefaultApp,
  openFileInEditor,
  openNotice,
  type FileOpenResult,
  type OpenTarget,
} from "../../core/lib/files/openFile";
import { findWorkspaceRoot } from "./repo";

type FileOpener = (cwd: string, path: string) => Promise<FileOpenResult>;

const OPENERS: Record<OpenTarget, FileOpener> = {
  "default app": openFileInDefaultApp,
  editor: openFileInEditor,
};

export function openPanelFile(
  path: string,
  target: OpenTarget,
  toast: ToastFn,
): void {
  void OPENERS[target](findWorkspaceRoot(), path).then((result) => {
    const notice = openNotice(result, path, target);
    toast(notice.message, { type: notice.type });
  });
}
