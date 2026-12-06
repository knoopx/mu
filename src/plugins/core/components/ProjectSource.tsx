import { readFile, stat } from "node:fs/promises";
import { createContext, useContext, type ReactNode } from "react";
import { readProjectMeta, type ProjectMeta } from "../lib/project/projectMeta";
import {
  readWorkspaceStatus,
  type WorkspaceStatus,
} from "../lib/workspace/workspaceStatus";

// Every read a project answers with is promised, never handed. The header and a
// row of the log both ask while the window is drawing, and the thread that draws
// is the one that would stop: a bookmark is a process spawn, a project's language
// is a walk over its folder, and a file is a read of its bytes.
export interface ProjectSource {
  workspace(cwd: string): Promise<WorkspaceStatus>;

  projectMeta(cwd: string): Promise<ProjectMeta>;

  /**
   * The text of a project file, or null when it is gone, is a folder, or stands
   * too big to read.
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
  // The scan itself is the library's, and the library answers it in one hand.
  // Promised all the same: whoever asks is never the thread that would stop.
  projectMeta: async (cwd) => readProjectMeta(cwd),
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
