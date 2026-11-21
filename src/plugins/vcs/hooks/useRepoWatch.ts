import { useEffect, useRef } from "react";
import { createPollWatcher, fileSample } from "adwaita-gpuix";
import { useRepoSource } from "../components/RepoSource";

export function useRepoWatch(
  cwd: string,
  enabled: boolean,
  onChanged: () => void,
): void {
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;
  const source = useRepoSource();
  useEffect(() => {
    if (!enabled) return;

    const target = source.opHeadPath(cwd);
    if (target === null) return;
    const watcher = createPollWatcher(
      () => fileSample(target),
      () => {
        onChangedRef.current();
      },
    );
    return () => watcher.stop();
  }, [cwd, enabled, source]);
}
