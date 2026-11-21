import { describe, expect, test } from "bun:test";
import { diffRowsOf } from "adwaita-gpuix";

import { recordChangeOf, snapshotTextOf } from "./diff";
import type { MemorySnapshot } from "../types";

const snapshot = (over: Partial<MemorySnapshot> = {}): MemorySnapshot => ({
  name: "one",
  kind: "fact",
  scope: "project",
  projectId: "/repo",
  summary: "one routing line",
  details: "first line\nsecond line\nthird line",
  tags: [],
  attributes: [],
  links: [],
  importance: 50,
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  sessionId: "",
  writeReason: "",
  ...over,
});

describe("recordChangeOf", () => {
  test("an edited line is one taken and one put, in the company it stands in", () => {
    const change = recordChangeOf(
      snapshot(),
      snapshot({
        version: 2,
        details: "first line\nsecond line, fixed\nthird line",
      }),
    );

    expect(change.unchanged).toBe(false);
    expect(change.wholesale).toBe(false);
    expect(change.added).toBe(1);
    expect(change.removed).toBe(1);
    expect(change.patch.split("\n")[0]).toBe("--- a/one.md");
    expect(change.patch.split("\n")[1]).toBe("+++ b/one.md");
    expect(change.patch).toContain("-second line");
    expect(change.patch).toContain("+second line, fixed");

    expect(change.patch).toContain(" first line");
    expect(change.patch).toContain(" third line");
  });

  test("a record's first version is a new file: no old side, every line put in", () => {
    const change = recordChangeOf(null, snapshot());

    expect(change.patch.split("\n")[0]).toBe("--- /dev/null");
    expect(change.patch).toContain("+++ b/one.md");
    expect(change.removed).toBe(0);
    expect(change.added).toBe(snapshotTextOf(snapshot()).split("\n").length);
    expect(change.patch).not.toContain("\n-");
  });

  test("two versions that wrote the same words leave no patch", () => {
    const change = recordChangeOf(snapshot(), snapshot());

    expect(change.unchanged).toBe(true);
    expect(change.patch).toBe("");
    expect(change.added).toBe(0);
    expect(change.removed).toBe(0);
  });

  test("a line taken with nothing put back: one row, and the counts say four lines became three", () => {
    const change = recordChangeOf(
      snapshot({ details: "keep\nlast\nkeep too" }),
      snapshot({ version: 2, details: "keep\nkeep too" }),
    );

    expect(change.removed).toBe(1);
    expect(change.added).toBe(0);

    expect(change.patch).toContain("@@ -1,5 +1,4 @@");

    const rows = diffRowsOf(change.patch);
    expect(rows.filter((row) => row.kind === "del").length).toBe(1);
    expect(rows.filter((row) => row.kind === "add").length).toBe(0);
    expect(rows.filter((row) => row.kind === "ctx").length).toBe(4);
  });

  test("the summary is part of the text: moving a clause out of it is a change", () => {
    const change = recordChangeOf(
      snapshot({
        summary: "the map pane paints tiles from the cache",
        details: "body",
      }),
      snapshot({
        version: 2,
        summary: "the map pane paints tiles",
        details: "body\nfrom the disk cache",
      }),
    );

    expect(change.unchanged).toBe(false);
    expect(change.patch).toContain("-the map pane paints tiles from the cache");
    expect(change.patch).toContain("+from the disk cache");
  });

  test("a pair past the cap is replaced, and says so", () => {
    const big = (word: string): string =>
      Array.from({ length: 950 }, (_, i) => `${word} ${String(i)}`).join("\n");

    const change = recordChangeOf(
      snapshot({ details: big("was") }),
      snapshot({ version: 2, details: big("now") }),
    );

    const lines = snapshotTextOf(snapshot({ details: big("was") })).split(
      "\n",
    ).length;
    expect(change.wholesale).toBe(true);
    expect(change.removed).toBe(lines);
    expect(change.added).toBe(lines);
  });

  test("the patch is the shape the log's diff rows read", () => {
    const change = recordChangeOf(
      snapshot({ details: "alpha\nbeta\ngamma\ndelta" }),
      snapshot({ version: 2, details: "alpha\nBETA\ngamma\ndelta\nepsilon" }),
    );

    const rows = diffRowsOf(change.patch);
    const kinds = rows.map((row) => row.kind);
    const counts = kinds.reduce<Record<string, number>>((tally, kind) => {
      tally[kind] = (tally[kind] ?? 0) + 1;
      return tally;
    }, {});

    expect(counts.del).toBe(1);
    expect(counts.add).toBe(2);
    expect(counts.hunk ?? 0).toBeGreaterThanOrEqual(1);

    expect(rows.every((row) => row.path === "one.md")).toBe(true);
  });
});
