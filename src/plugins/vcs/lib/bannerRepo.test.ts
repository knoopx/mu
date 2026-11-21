import { describe, expect, test } from "bun:test";
import type { Bookmark, Change } from "adwaita-gpuix";
import {
  bannerFeed,
  readBannerRepo,
  type BannerRepoReader,
} from "./bannerRepo";

const change = (id: string, description: string): Change => ({
  change_id: id,
  commit_id: `${id}-commit`,
  description,
  author: "knoopx",
  timestamp: "2026-11-14 09:41:12 +01:00",
  immutable: false,
  empty: false,
  has_conflicts: false,
  parents: [],
});

function reader(root: string | null = "/repo"): BannerRepoReader & {
  asked: string[];
} {
  const asked: string[] = [];
  return {
    asked,
    workspaceRoot: () => root,
    changes: async (revset) => {
      asked.push(revset);
      return [change("aaa", "first"), change("bbb", "second")];
    },
    bookmarks: async (): Promise<Bookmark[]> => [
      {
        name: "main",
        change_id: "aaa",
        description: "first",
        author: "knoopx",
        remote: "",
        reference: "refs/heads/main",
      },
      {
        name: "release",
        change_id: "aaa",
        description: "first",
        author: "knoopx",
        remote: "origin",
        reference: "origin/release",
      },
    ],
  };
}

describe("the banner's repo read", () => {
  test("blocks that mount together share one read of one revset", async () => {
    const source = reader();
    const [feed, heatmap] = await Promise.all([
      readBannerRepo(source, "/repo", "::"),
      readBannerRepo(source, "/repo", "::"),
    ]);
    expect(source.asked).toEqual(["::"]);
    expect(feed.changes).toHaveLength(2);
    expect(heatmap.changes).toBe(feed.changes);
  });

  test("a different revset is a different question, asked again", async () => {
    const source = reader();
    await Promise.all([
      readBannerRepo(source, "/repo", "::"),
      readBannerRepo(source, "/repo", "mine()"),
    ]);
    expect(source.asked).toEqual(["::", "mine()"]);
  });

  test("names the bookmarks pointing at each change, a remote one by its reference", async () => {
    const read = await readBannerRepo(reader(), "/repo", "::");
    const rows = bannerFeed(read.changes, read.bookmarks, 10);
    expect(rows[0]?.bookmarks).toEqual(["main", "origin/release"]);
    expect(rows[1]?.bookmarks).toEqual([]);
  });

  test("cuts the feed to the count the instance asked for", async () => {
    const read = await readBannerRepo(reader(), "/repo", "::");
    expect(bannerFeed(read.changes, read.bookmarks, 1)).toHaveLength(1);
  });

  test("outside a repository nothing is asked of the CLI", async () => {
    const source = reader(null);
    const read = await readBannerRepo(source, "/scratch", "::");
    expect(read.root).toBeNull();
    expect(read.changes).toEqual([]);
    expect(source.asked).toEqual([]);
  });

  test("a settled read is not kept: the next look re-asks the repository", async () => {
    const source = reader();
    await readBannerRepo(source, "/repo", "::");
    await readBannerRepo(source, "/repo", "::");
    expect(source.asked).toEqual(["::", "::"]);
  });
});
