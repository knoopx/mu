import { useEffect, useMemo, useState } from "react";
import {
  completionRowsOf,
  completionsOf,
  completionPathOf,
  directorySummaryOf,
  isDirectoryCompletion,
  listDirectory,
  pathTargetOf,
  type PathEntry,
} from "../lib/composer/pathCompletion";
import { panelIndex, panelQuery, panelTarget } from "../lib/composer/mode";
import type { ComposerMode } from "../lib/composer/mode";
import type { ComposerPanelRow } from "../components/composer/Composer";

export interface PathPanelState {
  /** The rows the band is handed: the names the letters under the caret narrow to. */
  rows: ComposerPanelRow[];
  /** The listing is still being read off the disk. */
  loading: boolean;
  /** What the folder under the cursor holds, once its names are read. */
  note: string | undefined;
}

interface Held {
  dir: string | null;
  entries: PathEntry[];
  loading: boolean;
}
const NOTHING: Held = { dir: null, entries: [], loading: false };

/**
 * The names one folder holds, read off the window's thread.
 *
 * The walk stands as a promise and the folder it is for is held beside it: a
 * paint that arrives before the answer does is handed an empty listing and told
 * it is still reading, never the names of the folder the caret left behind.
 */
function useDirectoryListing(dir: string | null): {
  entries: PathEntry[];
  loading: boolean;
} {
  const [held, setHeld] = useState<Held>(NOTHING);
  useEffect(() => {
    if (dir === null) return;
    let cancelled = false;
    listDirectory(dir).then((entries) => {
      if (!cancelled) setHeld({ dir, entries, loading: false });
    });
    return () => {
      cancelled = true;
    };
  }, [dir]);
  if (held.dir !== dir) return { entries: [], loading: dir !== null };
  return { entries: held.entries, loading: held.loading };
}

/**
 * The path panel's state, read off the folder the caret has reached into.
 *
 * The panel asks on every keystroke of a path, and a listing is a walk to the
 * filesystem, so the walk is never taken while the window waits: the letters
 * under the caret are split into the folder and the name being typed, the
 * folder is read once, and the narrowing is a pass over what was read.
 */
export function usePathCompletion(cwd: string, mode: ComposerMode): PathPanelState {
  const open = panelTarget(mode) === "path";
  const query = panelQuery(mode);
  // Pure: the folder the token stands in, and the letters of the name being
  // typed, are worked out from the line itself. The letters change between two
  // keystrokes and the folder does not, so the read is keyed on the folder.
  const target = useMemo(
    () => (open ? pathTargetOf(query, cwd) : null),
    [open, query, cwd],
  );
  const listing = useDirectoryListing(target?.dir ?? null);
  const rows = useMemo(
    () =>
      target === null
        ? []
        : completionRowsOf(completionsOf(listing.entries, target)),
    [target, listing.entries],
  );
  // The summary of the folder under the cursor is a walk of its own, keyed on
  // that folder, so it stands beside the listing rather than inside it.
  const summaryDir = useMemo(() => {
    const active = rows[panelIndex(mode, rows.length)];
    if (active === undefined || active.kind !== "option") return null;
    return isDirectoryCompletion(active.key)
      ? completionPathOf(active.key, cwd)
      : null;
  }, [rows, mode, cwd]);
  const summary = useDirectoryListing(summaryDir);
  const note =
    summaryDir === null || summary.loading
      ? undefined
      : directorySummaryOf(summary.entries);
  return useMemo(
    () => ({ rows, loading: open && listing.loading, note }),
    [rows, open, listing.loading, note],
  );
}