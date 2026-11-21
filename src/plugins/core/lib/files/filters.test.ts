import { describe, expect, test } from "bun:test";
import {
  ALL_FILES,
  FILE_FILTERS,
  fileFilterCounts,
  fileFilterIdsOf,
  fileFilterNoun,
  fileFilterRows,
  filterCountOf,
  filterPaths,
  matchesFileFilter,
} from "./filters";

const PATHS = [
  "README.md",
  "docs/notes.txt",
  "docs/screen.png",
  "LICENSE",
  "CHANGELOG",
  "src/app.tsx",
  "src/lib/engine.ts",
  "src/legacy/app.js",
  "dist/bundle.js",
  "crates/core/lib.rs",
  "cmd/main.go",
  "scripts/deploy.py",
  "run.sh",
  "styles/panel.css",
  "package.json",
  "config/database.ini",
  "bun.lock",
  "data/rows.csv",
  "notes/session.jsonl",
  "assets/logo.svg",
  "public/clip.mp4",
  "lib/native.so",
  ".gitignore",
  "Makefile",
];

const countOf = (id: string): number =>
  fileFilterCounts(PATHS).find((row) => row.id === id)?.count ?? -1;

describe("counting a folder", () => {
  test("every filter counts the files of its kind", () => {
    expect(countOf("docs")).toBe(4);
    expect(countOf("typescript")).toBe(2);
    expect(countOf("javascript")).toBe(2);
    expect(countOf("rust")).toBe(1);
    expect(countOf("images")).toBe(2);
    expect(countOf("media")).toBe(1);
    expect(countOf("binaries")).toBe(1);
  });

  test("a filter that matches nothing is not on offer", () => {
    const rows = fileFilterCounts(["src/a.ts", "README.md"]);
    expect(rows.map((row) => row.id)).toContain("docs");
    expect(rows.map((row) => row.id)).not.toContain("images");
    expect(rows.map((row) => row.id)).not.toContain("rust");
    for (const row of rows) expect(row.count).toBeGreaterThan(0);
  });

  test("the fullest filter stands first", () => {
    const rows = fileFilterCounts(PATHS);
    for (let i = 1; i < rows.length; i++)
      expect(rows[i - 1]!.count).toBeGreaterThanOrEqual(rows[i]!.count);

    const ids = new Set(FILE_FILTERS.map((filter) => filter.id));
    expect(rows.every((row) => ids.has(row.id))).toBe(true);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });

  test("the source figure is the language table's answer, not the panel's", () => {
    expect(countOf("source")).toBe(10);
    expect(filterPaths(PATHS, "source")).toContain("config/database.ini");
    expect(filterPaths(PATHS, "source")).not.toContain("package.json");
  });
});

describe("one path, one filter", () => {
  test("the reset takes every file, and a filter takes its own", () => {
    expect(filterPaths(PATHS, ALL_FILES).length).toBe(PATHS.length);
    expect(filterPaths(PATHS, "images")).toEqual([
      "docs/screen.png",
      "assets/logo.svg",
    ]);
    expect(matchesFileFilter("crates/core/lib.rs", "rust")).toBe(true);
    expect(matchesFileFilter("crates/core/lib.rs", "go")).toBe(false);
  });

  test("a name with no extension is still a kind of file", () => {
    expect(matchesFileFilter("LICENSE", "docs")).toBe(true);
    expect(matchesFileFilter("project/CHANGELOG", "docs")).toBe(true);
  });

  test("a dotfile has no type, and a file in two kinds is in both", () => {
    expect(fileFilterIdsOf(".gitignore")).toEqual([]);

    expect(fileFilterIdsOf("config/database.ini")).toContain("config");
    expect(fileFilterIdsOf("config/database.ini")).toContain("source");
  });

  test("a filter with no row holds no files", () => {
    const counts = fileFilterCounts(["src/a.ts"]);
    expect(filterCountOf(counts, "rust", 1)).toBe(0);
    expect(filterCountOf(counts, ALL_FILES, 1)).toBe(1);
  });
});

describe("the picker's list", () => {
  test("the way out stands first, and carries the folder's whole count", () => {
    const counts = fileFilterCounts(PATHS);
    const rows = fileFilterRows(counts, PATHS.length, "");
    expect(rows[0]!.id).toBe(ALL_FILES);
    expect(rows[0]!.count).toBe(PATHS.length);

    expect(
      rows
        .map((row) => row.id)
        .slice(1)
        .sort(),
    ).toEqual(counts.map((row) => row.id).sort());
  });

  test("a word narrows the list, and an extension names its filter", () => {
    const counts = fileFilterCounts(PATHS);
    expect(
      fileFilterRows(counts, PATHS.length, "imag")
        .filter((row) => row.id !== ALL_FILES)
        .map((row) => row.id),
    ).toEqual(["images"]);
    expect(
      fileFilterRows(counts, PATHS.length, "md")
        .filter((row) => row.id !== ALL_FILES)
        .map((row) => row.id),
    ).toEqual(["docs"]);

    expect(fileFilterRows(counts, PATHS.length, "zzz")).toEqual([]);
    expect(
      fileFilterRows(counts, PATHS.length, "imag").map((row) => row.id),
    ).toEqual(["images"]);
  });

  test("the words in a sentence name the filter", () => {
    expect(fileFilterNoun(ALL_FILES)).toBe("files");
    expect(fileFilterNoun("docs")).toBe("documentation");
    expect(fileFilterNoun("images")).toBe("images");
  });
});
