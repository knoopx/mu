import { useEffect, useState } from "react";
import type { ProjectMeta } from "../lib/project/projectMeta";
import { useProjectSource } from "../components/ProjectSource";

const UNKNOWN: ProjectMeta = { language: null, license: null };

export function useProjectMeta(cwd: string): ProjectMeta {
  const source = useProjectSource();
  const [meta, setMeta] = useState<ProjectMeta>(UNKNOWN);
  // A project's language is a walk over its folder, and the walk would stand on
  // the thread that draws: the header opens with none and takes the answer when
  // it lands, off that thread.
  useEffect(() => {
    let live = true;
    void source
      .projectMeta(cwd)
      .then((next) => {
        if (live) setMeta(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [cwd, source]);
  return meta;
}
