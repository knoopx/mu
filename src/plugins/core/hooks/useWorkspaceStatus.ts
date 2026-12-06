import { useEffect, useState } from "react";
import { useProjectSource } from "../components/ProjectSource";
import {
  shortenPath,
  type WorkspaceStatus,
} from "../lib/workspace/workspaceStatus";

export function useWorkspaceStatus(cwd: string): WorkspaceStatus {
  const data = useProjectSource();
  const [workspace, setWorkspace] = useState<WorkspaceStatus>(() => ({
    projectPath: shortenPath(cwd),
    bookmark: null,
  }));
  // The bookmark is asked for and lands when it answers: the header draws with
  // the path it already holds rather than the window stopping until the CLI
  // replies. A read that answers after the folder moved is not the answer.
  useEffect(() => {
    let live = true;
    void data
      .workspace(cwd)
      .then((next) => {
        if (live) setWorkspace(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [cwd, data]);
  return workspace;
}
