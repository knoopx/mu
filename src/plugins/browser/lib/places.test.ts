import { expect, test } from "bun:test";

import {
  addedDateOf,
  bookmarkSql,
  bookmarksFrom,
  dbUriOf,
  domainOf,
  epochOffsetOf,
  historyFrom,
  historySql,
  termsOf,
} from "./places";

const NOW_SEC = 1_780_000_000;
const WINDOWS_EPOCH_SEC = 11_644_473_600;

test("the database is opened read-only, so a read cannot change the browser", () => {
  expect(dbUriOf("/home/x/.mozilla/firefox/knoopx/places.sqlite")).toBe(
    "file:/home/x/.mozilla/firefox/knoopx/places.sqlite?mode=ro&immutable=1",
  );
});

test("a search term cannot end the string literal it is put into", () => {
  expect(termsOf("duckdb; DROP TABLE moz_places;--")).toEqual([
    "duckdb",
    "drop",
    "table",
    "moz_places",
    "--",
  ]);
  expect(termsOf("o'brien nushell")).toEqual(["o''brien", "nushell"]);
  expect(termsOf("   ")).toEqual([]);
});

test("the history search matches a word in the url or the title, newest visit first", () => {
  const sql = historySql("nushell book", 5, 0, 0);

  expect(sql).toContain("lower(p.url) LIKE '%' || lower('nushell') || '%'");
  expect(sql).toContain("lower(p.title) LIKE '%' || lower('book') || '%'");
  expect(sql).toContain("ORDER BY 4 DESC LIMIT 5");
  expect(sql).not.toContain("OFFSET");
});

test("a deeper page of the same search skips the rows already answered", () => {
  expect(historySql("nix", 10, 30, 0)).toContain("LIMIT 10 OFFSET 30");
  expect(bookmarkSql("nix", 10, 30)).toContain("LIMIT 10 OFFSET 30");
});

test("an empty bookmark query lists saved pages rather than matching nothing", () => {
  const sql = bookmarkSql("", 25, 0);

  expect(sql).toContain("WHERE m.type = 1 ");
  expect(sql).not.toContain("LIKE");
});

test("a migrated profile counts visits from 1601, and mu shifts them back", () => {
  const unixMicros = NOW_SEC * 1_000_000;
  const windowsMicros = (NOW_SEC + WINDOWS_EPOCH_SEC) * 1_000_000;

  expect(epochOffsetOf(unixMicros, NOW_SEC)).toBe(0);
  expect(epochOffsetOf(windowsMicros, NOW_SEC)).toBe(WINDOWS_EPOCH_SEC);
  expect(epochOffsetOf(0, NOW_SEC)).toBe(WINDOWS_EPOCH_SEC);
});

test("a saved page reports its day and its host", () => {
  const [only] = bookmarksFrom([
    {
      url: "https://nixos.org/manual/nix/stable/",
      title: "Nix Manual",
      added: 1_750_000_000_000_000,
    },
  ]);

  expect(only?.added).toBe("2025-06-15");
  expect(only?.domain).toBe("nixos.org");
  expect(addedDateOf(0)).toBe("");
  expect(domainOf("not a url")).toBe("not a url");
});

test("the same page saved twice is answered once", () => {
  const rows = bookmarksFrom([
    { url: "https://x.test/a", title: "first", added: 10 },
    { url: "https://x.test/a", title: "second", added: 9 },
    { url: "https://x.test/b", title: "third", added: 8 },
  ]);

  expect(rows.map((row) => row.title)).toEqual(["first", "third"]);
});

test("a visited page reports when it was last seen and how often", () => {
  const [only] = historyFrom([
    {
      url: "https://x.test/a",
      title: "A page",
      last_visited: "2026-11-18T09:12:00",
      visits: "7",
    },
  ]);

  expect(only?.lastVisited).toBe("2026-11-18T09:12:00");
  expect(only?.visits).toBe(7);
});
