import { useCallback, useRef } from "react";

export interface ReloadAll {
  changed(): void;

  note(reload: () => void): void;
}

export function useReloadAll(): ReloadAll {
  const reloadRef = useRef<() => void>(() => {});

  const changed = useCallback((): void => {
    reloadRef.current();
  }, []);

  const note = useCallback((reload: () => void): void => {
    reloadRef.current = reload;
  }, []);

  return { changed, note };
}
