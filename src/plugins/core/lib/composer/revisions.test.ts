import { describe, expect, test } from "bun:test";

import {
  listedRevisions,
  revisionBandCursor,
  revisionBandOf,
  revisionBarOf,
  revisionCursorAt,
  revisionPanelRows,
  revisionStepIndex,
  revisionWindowOf,
  type RevisionShape,
} from "./revisions";

const ROWS = 6;

const shape = (over: Partial<RevisionShape> = {}): RevisionShape => ({
  version: 2,
  word: "changed",
  icon: "edit-note",
  reason: "the reason the writer gave",
  at: 1_700_000_000_000,
  ...over,
});

const pastOf = (versions: readonly number[]) =>
  versions.map((version) => ({ version }));

describe("the version list the pane draws", () => {
  test("the list holds the newest versions up to the number of rows", () => {
    const listed = listedRevisions(pastOf([9, 8, 7, 6, 5, 4, 3, 2, 1]), ROWS);
    expect(listed).toHaveLength(ROWS);
    expect(listed[0]?.version).toBe(9);
    expect(listed[5]?.version).toBe(4);
  });

  test("the cursor stands on the newest version until a press moves it", () => {
    const listed = listedRevisions(pastOf([3, 2, 1]), ROWS);
    expect(revisionCursorAt(listed, null)).toBe(0);
    expect(revisionCursorAt(listed, { version: 2 })).toBe(1);
  });

  test("a version the list no longer holds falls back to its top row", () => {
    const listed = listedRevisions(pastOf([9, 8, 7]), ROWS);
    expect(revisionCursorAt(listed, { version: 4 })).toBe(0);
    expect(revisionCursorAt([], null)).toBe(-1);
  });

  test("a step moves one row and clamps at the ends of the page", () => {
    const rows = 4;
    expect(revisionStepIndex(0, "down", rows)).toBe(1);
    expect(revisionStepIndex(1, "up", rows)).toBe(0);
    expect(revisionStepIndex(0, "up", rows)).toBe(0);
    expect(revisionStepIndex(rows - 1, "down", rows)).toBe(rows - 1);
    expect(revisionStepIndex(0, "first", rows)).toBe(0);
    expect(revisionStepIndex(0, "last", rows)).toBe(rows - 1);
    expect(revisionStepIndex(-1, "down", 0)).toBe(-1);
  });

  test("a page is the list, so a step never leaves the rows the pane drew", () => {
    const listed = listedRevisions(pastOf([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]), 6);
    const landed = revisionStepIndex(
      revisionCursorAt(listed, null),
      "page-down",
      listed.length,
    );
    expect(landed).toBe(listed.length - 1);
    expect(listed[landed]?.version).toBe(10 - ROWS + 1);
  });
});

describe("the window the pane reads", () => {
  test("a past shorter than the record's number still counts its own number", () => {
    const window = revisionWindowOf(pastOf([40, 39]), null, 40, ROWS);
    expect(window.chosen).toBe(40);
    expect(window.listed).toHaveLength(2);
    expect(window.entry?.version).toBe(40);
  });

  test("a record with no past is read at the version it stands on", () => {
    const window = revisionWindowOf([], null, 7, ROWS);
    expect(window.at).toBe(-1);
    expect(window.chosen).toBe(7);
    expect(window.entry).toBeUndefined();
  });

  test("the picked version picks the entry the page is built from", () => {
    const revisions = [
      { version: 3, word: "kept" },
      { version: 2, word: "replaced" },
      { version: 1, word: "written" },
    ];
    const window = revisionWindowOf(revisions, { version: 2 }, 3, ROWS);
    expect(window.at).toBe(1);
    expect(window.chosen).toBe(2);
    expect(window.entry?.word).toBe("replaced");
  });
});

describe("a version's row", () => {
  test("the row names the version, its write and its moment", () => {
    const row = revisionBandOf(shape(), { lineChars: 64 });
    expect(row.key).toBe("2");
    expect(row.label).toBe("v2 · changed");
    expect(row.icon).toBe("edit-note");
    expect(row.reason).toBe("the reason the writer gave");
    expect(row.age).not.toBe("");
  });

  test("a reason longer than a row is cut to one line, not wrapped to two", () => {
    const row = revisionBandOf(shape({ reason: "a".repeat(300) }), {
      lineChars: 64,
    });
    expect(row.reason.length).toBeLessThan(300);
    expect(row.reason).not.toContain("\n");
  });

  test("the rows stand in the list's columns, one line each", () => {
    const band = revisionBandOf(shape(), { lineChars: 64 });
    const rows = revisionPanelRows([band]);
    const row = rows[0];
    if (row?.kind !== "option")
      throw new Error("a version row is an option row");

    expect(row.key).toBe("2");
    expect(row.description).toBe("the reason the writer gave");
    expect(row.figures).toHaveLength(1);
    expect(row.figures?.[0]?.icon).toBe("history");
    expect(row.figures?.[0]?.text).toBe(band.age);
  });

  test("a version row marks nothing, because the cursor does", () => {
    const rows = revisionPanelRows([
      revisionBandOf(shape(), { lineChars: 64 }),
    ]);
    const row = rows[0];
    if (row?.kind !== "option")
      throw new Error("a version row is an option row");

    expect(row.picked).toBeUndefined();
    expect(row.figures).toHaveLength(1);
    for (const figure of row.figures ?? []) expect(figure.kbd).toBeUndefined();
  });
});

describe("the cursor over the version list", () => {
  test("the cursor reports the rows the pane drew, and holds them only when told", () => {
    const cursor = revisionBandCursor({
      listed: listedRevisions(pastOf([3, 2, 1]), ROWS),
      held: false,
      picked: null,
      focus: () => {},
      pick: () => {},
    });
    expect(cursor.rows).toBe(3);
    expect(cursor.held).toBe(false);
  });

  test("a step moves the pick to the row the cursor landed on", () => {
    const picked: number[] = [];
    const cursor = revisionBandCursor({
      listed: listedRevisions(pastOf([3, 2, 1]), ROWS),
      held: true,
      picked: { version: 3 },
      focus: () => {},
      pick: (version) => picked.push(version),
    });
    cursor.step("down");
    cursor.step("first");
    cursor.step("last");
    expect(picked).toEqual([2, 3, 1]);
  });

  test("a step past the end of the list picks the row it already stands on", () => {
    const picked: number[] = [];
    const cursor = revisionBandCursor({
      listed: listedRevisions(pastOf([3, 2, 1]), ROWS),
      held: true,
      picked: { version: 1 },
      focus: () => {},
      pick: (version) => picked.push(version),
    });
    cursor.step("down");
    expect(picked).toEqual([1]);
  });

  test("an empty list answers no step", () => {
    const picked: number[] = [];
    const cursor = revisionBandCursor({
      listed: [],
      held: true,
      picked: null,
      focus: () => {},
      pick: (version) => picked.push(version),
    });
    cursor.step("down");
    expect(picked).toEqual([]);
  });
});

describe("the bar under the list", () => {
  test("the bar counts the whole past and says which version the page reads", () => {
    expect(
      revisionBarOf({ chosen: 4, total: 11, live: 4, standing: true }),
    ).toBe("v4 of 11 · as it stands");
    expect(
      revisionBarOf({ chosen: 2, total: 11, live: 4, standing: false }),
    ).toBe("v2 of 11 · as it stood · live is v4");
  });

  test("a plugin may add its own figures to the end of the bar", () => {
    expect(
      revisionBarOf({
        chosen: 2,
        total: 3,
        live: 3,
        standing: false,
        suffix: " · +1 −1",
      }),
    ).toBe("v2 of 3 · as it stood · live is v3 · +1 −1");
  });
});
