import { spawnWindowIn } from "../../../window/newWindow";
import { displayPath } from "../../core/lib/utils/paths";
import type { ProjectWindowResult } from "../types";

export async function openProjectWindow(
  path: string,
): Promise<ProjectWindowResult> {
  return spawnWindowIn(path);
}

export function projectWindowNotice(result: ProjectWindowResult): string {
  return result.ok
    ? `New window in ${displayPath(result.cwd)}`
    : `New window failed: ${result.error}`;
}
