import { bookmarksByChange, type Bookmark, type Change } from "adwaita-gpuix";

export interface BannerRepoReader {
  workspaceRoot(cwd: string): string | null;

  changes(revset: string): Promise<Change[]>;

  bookmarks(): Promise<Bookmark[]>;
}

export interface BannerRepoRead {
  root: string | null;

  revset: string;
  changes: Change[];

  bookmarks: Map<string, string[]>;
}

const runs = new WeakMap<
  BannerRepoReader,
  Map<string, Promise<BannerRepoRead>>
>();

export function readBannerRepo(
  reader: BannerRepoReader,
  cwd: string,
  revset: string,
): Promise<BannerRepoRead> {
  const key = `${cwd}\u0000${revset}`;
  const mine = runs.get(reader) ?? new Map<string, Promise<BannerRepoRead>>();
  runs.set(reader, mine);
  const running = mine.get(key);
  if (running !== undefined) return running;

  const run = (async (): Promise<BannerRepoRead> => {
    const root = reader.workspaceRoot(cwd);
    if (root === null)
      return { root: null, revset, changes: [], bookmarks: new Map() };
    const [changes, bookmarks] = await Promise.all([
      reader.changes(revset),
      reader.bookmarks(),
    ]);
    return { root, revset, changes, bookmarks: bookmarksByChange(bookmarks) };
  })();

  mine.set(key, run);
  void run.finally(() => {
    if (mine.get(key) === run) mine.delete(key);
  });
  return run;
}

export interface BannerFeedRow {
  change: Change;
  bookmarks: string[];
}

export function bannerFeed(
  changes: readonly Change[],
  bookmarks: ReadonlyMap<string, string[]>,
  count: number,
): BannerFeedRow[] {
  return changes.slice(0, count).map((change) => ({
    change,
    bookmarks: bookmarks.get(change.change_id) ?? [],
  }));
}
