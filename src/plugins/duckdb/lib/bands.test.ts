import { describe, expect, test } from "bun:test";

import {
  bodyHeightOf,
  gridBandOf,
  MIN_COLUMN,
  paneRowsOf,
  tableWidthOf,
} from "./bands";

const ROW = 24;
const HEADER = 30;

const budget = (paneHeight: number) =>
  paneRowsOf({ paneHeight, row: ROW, header: HEADER });

describe("the Database pane's rows", () => {
  test("the grid is told a height, because a table with none draws nothing", () => {
    const rows = budget(400);

    expect(rows.gridHeight).toBe(400);
    expect(rows.gridLines).toBe(15);

    expect(HEADER + rows.gridLines * ROW).toBeLessThanOrEqual(rows.gridHeight);
  });

  test("a pane with no room for a row draws no rows", () => {
    expect(budget(0).gridHeight).toBe(0);
    expect(budget(0).gridLines).toBe(0);
    expect(budget(HEADER - 1).gridLines).toBe(0);
  });

  test("a row that does not fit under the header is not drawn anyway", () => {
    const one = budget(HEADER + ROW + 23);
    expect(one.gridLines).toBe(1);
    expect(HEADER + one.gridLines * ROW).toBeLessThanOrEqual(one.gridHeight);

    expect(budget(HEADER + ROW - 1).gridLines).toBe(0);
  });

  test("a short answer takes its own height, not the ceiling", () => {
    const rows = budget(400);
    expect(
      gridBandOf({
        gridHeight: rows.gridHeight,
        header: HEADER,
        row: ROW,
        lines: 2,
      }),
    ).toBe(HEADER + 2 * ROW);

    expect(
      gridBandOf({
        gridHeight: rows.gridHeight,
        header: HEADER,
        row: ROW,
        lines: 400,
      }),
    ).toBe(rows.gridHeight);

    expect(
      gridBandOf({
        gridHeight: rows.gridHeight,
        header: HEADER,
        row: ROW,
        lines: 0,
      }),
    ).toBe(HEADER);
  });
});

const HEAD = 12;
const VALUE = 15;
const PAD = 8;
const COLUMN_GAP = 11;

const extent = (columns: string[], rows: string[][]) =>
  tableWidthOf({
    columns,
    rows,
    headSize: HEAD,
    valueSize: VALUE,
    gap: COLUMN_GAP,
    padX: PAD,
  });

const LINE = 18;

const cost = (lines: number) =>
  bodyHeightOf({ row: ROW, header: HEADER, line: LINE, lines });

describe("the height of the whole body", () => {
  test("a two-row answer is a header and two lines, and nothing else", () => {
    expect(cost(2)).toBe(HEADER + 2 * ROW);
  });

  test("an answer with no rows costs one line of words, not an empty grid", () => {
    expect(cost(0)).toBe(LINE);
    expect(cost(0)).toBeLessThan(cost(1));
  });

  test("every line the answer has is charged, and each costs the table's own row", () => {
    for (const lines of [2, 12, 40])
      expect(cost(lines) - cost(lines - 1)).toBe(ROW);
    expect(cost(1) - cost(0)).toBe(HEADER + ROW - LINE);
  });

  test("a long answer asks for more than the pane will give it, and scrolls", () => {
    expect(cost(40)).toBe(HEADER + 40 * ROW);
    expect(cost(40)).toBeGreaterThan(400);
  });
});

describe("the width of the grid's table", () => {
  test("a column is as wide as the widest word standing in it", () => {
    expect(extent(["name"], [["Northwind", "103"]])).toBe(81 + PAD * 2);
    expect(extent(["name", "total"], [["Northwind", "103"]])).toBe(
      81 + 36 + COLUMN_GAP + PAD * 2,
    );
  });

  test("a header wider than its values sizes the column", () => {
    expect(extent(["firstKeptEntryId"], [["103"], ["7"]])).toBe(
      Math.ceil(16 * HEAD * 0.6) + PAD * 2,
    );
  });

  test("only the rows the grid draws are measured", () => {
    const headers = extent(["name", "total"], []);
    expect(headers).toBe(29 + 36 + COLUMN_GAP + PAD * 2);
    expect(extent(["name", "total"], [["Northwind", "103"]])).toBeGreaterThan(
      headers,
    );
  });

  test("a column of empty cells still costs its slot", () => {
    expect(extent(["a", "b"], [["", ""]])).toBe(
      MIN_COLUMN * 2 + COLUMN_GAP + PAD * 2,
    );
  });

  test("a wide answer asks for more than the pane holds", () => {
    const columns = [
      "type",
      "version",
      "id",
      "timestamp",
      "cwd",
      "parentId",
      "provider",
      "modelId",
      "thinkingLevel",
      "message",
      "summary",
      "firstKeptEntryId",
      "tokensBefore",
      "details",
      "fromHook",
      "systemMessage",
    ];
    const wide = extent(columns, [
      columns.map(() => "01a1e07a-4d7a-75e2-b2f3-72f173079149"),
    ]);
    expect(wide).toBeGreaterThan(1280);
  });
});
