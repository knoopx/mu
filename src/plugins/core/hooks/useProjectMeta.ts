import { useMemo } from "react";
import type { ProjectMeta } from "../lib/project/projectMeta";
import { useProjectSource } from "../components/ProjectSource";

export function useProjectMeta(cwd: string): ProjectMeta {
  const source = useProjectSource();
  return useMemo(() => source.projectMeta(cwd), [source, cwd]);
}
