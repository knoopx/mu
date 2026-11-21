import { useCallback, useEffect, useState } from "react";
import type { Change } from "adwaita-gpuix";
import { useRepoSource } from "../components/RepoSource";
import { failMessage } from "../lib/repo";
import { readBannerRepo } from "../lib/bannerRepo";

export interface BannerRepoState {
  root: string | null;

  changes: Change[];
  bookmarks: Map<string, string[]>;

  loading: boolean;
  error: string | null;

  reload(): void;
}

const EMPTY_BOOKMARKS = new Map<string, string[]>();

export function useBannerRepo(
  cwd: string,
  revset: string,
  active: boolean,
): BannerRepoState {
  const source = useRepoSource();
  const [changes, setChanges] = useState<Change[]>([]);
  const [bookmarks, setBookmarks] =
    useState<Map<string, string[]>>(EMPTY_BOOKMARKS);
  const [root, setRoot] = useState<string | null>(null);
  const [loading, setLoading] = useState(active);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback((): void => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!active) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void readBannerRepo(source, cwd, revset)
      .then((read) => {
        if (cancelled) return;
        setRoot(read.root);
        setChanges(read.changes);
        setBookmarks(read.bookmarks);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(failMessage(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [source, cwd, revset, active, nonce]);

  return { root, changes, bookmarks, loading, error, reload };
}
