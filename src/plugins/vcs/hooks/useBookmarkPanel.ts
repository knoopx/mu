import { useCallback, useEffect, useState } from "react";
import { bookmarkNames } from "adwaita-gpuix";
import { useRepoSource } from "../components/RepoSource";

export interface BookmarkPanelOptions {
  open: boolean;
}

export interface BookmarkPanelApi {
  names: string[];

  loading: boolean;

  loaded(): boolean;
}

export function useBookmarkPanel(
  options: BookmarkPanelOptions,
): BookmarkPanelApi {
  const { open } = options;
  const repo = useRepoSource();
  const [names, setNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    repo
      .bookmarks()
      .then((bookmarks) => {
        if (!cancelled) setNames(bookmarkNames(bookmarks));
      })
      .catch(() => {
        if (!cancelled) setNames([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, repo]);

  const loaded = useCallback(
    (): boolean => open && loading === false,
    [loading, open],
  );

  return { names, loading, loaded };
}
