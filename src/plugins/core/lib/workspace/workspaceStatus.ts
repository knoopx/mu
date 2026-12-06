import { currentBookmark } from "../../../vcs/lib/repo";

export interface WorkspaceStatus {
  projectPath: string;

  bookmark: string | null;
}

export function shortenPath(
  path: string,
  home: string = process.env.HOME ?? "/home",
): string {
  if (!path) return path;
  if (home && (path === home || path.startsWith(`${home}/`)))
    return `~${path.slice(home.length)}`;
  if (path.startsWith("/home/")) return `~${path.slice("/home".length)}`;
  return path;
}

// Promised, never handed: asking the CLI which bookmark stands here is a process
// spawn, and the thread that asks it is the thread that draws the log.
export async function readWorkspaceStatus(
  cwd: string = process.cwd(),
): Promise<WorkspaceStatus> {
  return {
    projectPath: shortenPath(cwd),
    bookmark: await currentBookmark(cwd),
  };
}
