import { unlinkSync } from "node:fs";
import { forgetProjectText } from "./projectText";
import { projectFile } from "./projectPath";

export interface FileDeleteResult {
  ok: boolean;
  error?: string;
}

export function deleteFile(cwd: string, path: string): FileDeleteResult {
  const file = projectFile(cwd, path);
  if (!file.ok) return file;

  try {
    unlinkSync(file.target);
    forgetProjectText(file.target);
    return { ok: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { ok: false, error: reason };
  }
}
