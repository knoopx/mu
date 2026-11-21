import { withoutMuLoaderEnv } from "../utils/loaderEnv";
import { launchDefaultApp, spawnProgram } from "../../../../utils/launcher";
import { projectFile } from "./projectPath";

export interface FileOpenResult {
  ok: boolean;
  error?: string;
}

export type OpenTarget = "editor" | "default app";

const editorCommand = (): string => process.env.EDITOR ?? "vi";

export function openNotice(
  result: FileOpenResult,
  name: string,
  target: OpenTarget,
): { message: string; type: "info" | "warning" } {
  return result.ok
    ? { message: `Opening ${name} in the ${target}`, type: "info" }
    : {
        message: `Open failed: ${result.error ?? "unknown error"}`,
        type: "warning",
      };
}

export async function openFileInEditor(
  cwd: string,
  path: string,
): Promise<FileOpenResult> {
  const file = projectFile(cwd, path);
  if (!file.ok) return file;

  const command = editorCommand();
  try {
    await spawnProgram(command, file.target, withoutMuLoaderEnv(process.env));
    return { ok: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `${command} could not be started — ${reason}` };
  }
}

export async function openFileInDefaultApp(
  cwd: string,
  path: string,
): Promise<FileOpenResult> {
  const file = projectFile(cwd, path);
  if (!file.ok) return file;

  return launchDefaultApp(file.target, withoutMuLoaderEnv(process.env));
}
