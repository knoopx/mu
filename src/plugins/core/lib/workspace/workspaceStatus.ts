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

export function readWorkspaceStatus(
  cwd: string = process.cwd(),
): WorkspaceStatus {
  return { projectPath: shortenPath(cwd), bookmark: currentBookmark(cwd) };
}
