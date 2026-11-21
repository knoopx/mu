import { readFile, stat } from "node:fs/promises";
import { createContext, useContext, type ReactNode } from "react";
import { readProjectMeta, type ProjectMeta } from "../lib/project/projectMeta";
import {
  readWorkspaceStatus,
  type WorkspaceStatus,
} from "../lib/workspace/workspaceStatus";

export interface ProjectSource {
  workspace(cwd: string): WorkspaceStatus;

  projectMeta(cwd: string): ProjectMeta;

  /**
   * The text of a project file, or null when it is gone, is a folder, or stands
   * too big to read.
   *
   * The answer is always promised, never handed: a row of the log asks for a file
   * while it draws, and the thread that draws is the one that would stop.
   */
  readFile(path: string): Promise<string | null>;
}

// A row paints forty lines of a file, not a whole build log: past this size the
// answer is that the file is not worth holding.
const MAX_PROJECT_TEXT_BYTES = 512 * 1024;

async function readText(path: string): Promise<string | null> {
  try {
    const info = await stat(path);
    if (info.size > MAX_PROJECT_TEXT_BYTES) return null;
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

const LIVE_PROJECT: ProjectSource = {
  workspace: (cwd) => readWorkspaceStatus(cwd),
  projectMeta: (cwd) => readProjectMeta(cwd),
  readFile: (path) => readText(path),
};

const ProjectSourceContext = createContext<ProjectSource>(LIVE_PROJECT);

export function ProjectSourceProvider(props: {
  source: ProjectSource;
  children: ReactNode;
}) {
  return (
    <ProjectSourceContext.Provider value={props.source}>
      {props.children}
    </ProjectSourceContext.Provider>
  );
}

export const useProjectSource = (): ProjectSource =>
  useContext(ProjectSourceContext);
