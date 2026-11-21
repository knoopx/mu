import { afterEach, describe, expect, test } from "vitest";
import { releaseAll, type Screen } from "../../../../test/harness";
import {
  logRow,
  plates,
  platesAround,
  type Plate,
} from "../../../../test/stage/log";
import { DUCKDB_COMMAND } from "../constants";
import {
  LAST_QUARTER_VIEW,
  SALES_STORES,
  SALES_TYPO,
  SESSION_CATALOG,
} from "./fixtures/sql-lab";
import {
  toolCallFixture,
  type ToolFixture,
} from "../../../../test/fixtures/tool";

const call = (
  id: string,
  args: Record<string, unknown>,
  figure: unknown,
  status: ToolFixture["status"] = "ok",
): ToolFixture =>
  toolCallFixture(id, DUCKDB_COMMAND, args, status, "", { details: figure });

const stores = () =>
  logRow(call("c-stores", { sql: "select …" }, SALES_STORES));

// The grid is code ink, so the plate over it is found by geometry: the band whose
// box holds the grid's box.
const plateHoldingGrid = (screen: Screen): Plate[] => {
  const grid = screen.every("code")[0];
  expect(grid).toBeDefined();
  const box = screen.boundsOf(grid!);
  expect(box).not.toBeNull();
  return plates(screen).filter(
    (plate) =>
      box !== null &&
      plate.y <= box.y &&
      plate.y + plate.height >= box.y + box.height,
  );
};

afterEach(releaseAll);

describe("a query's answer", () => {
  test("its grid is set in mono, because the columns are the answer", async () => {
    const screen = await stores();

    expect(screen.codeMentions("S-1014")).toBeGreaterThan(0);
    expect(screen.codeMentions("Barcelona nord")).toBeGreaterThan(0);
    expect(screen.codeMentions("revenue")).toBeGreaterThan(0);
  });

  test("it draws a dozen rows and counts none of the rows the answer carries", async () => {
    const screen = await stores();
    expect(screen.says("S-1091")).toBe(true);
    expect(screen.says("S-1098")).toBe(false);

    expect(screen.says("carried in the answer")).toBe(false);
  });

  test("the header carries the answer's extent, and the grid adds no line of its own", async () => {
    const screen = await stores();

    expect(screen.says("50 of 214")).toBe(true);
    expect(screen.says("31")).toBe(true);

    expect(screen.mentions("the cut is not the answer")).toBe(0);
  });

  test("it stands in one plate, the grid flattened onto the answer's own band", async () => {
    const screen = await stores();

    expect(plateHoldingGrid(screen)).toHaveLength(1);
  });
});

describe("a statement the engine refused", () => {
  test("it keeps the engine's own words, caret and all", async () => {
    const screen = await logRow(
      call("c-typo", { sql: "select * from salez" }, SALES_TYPO),
    );
    expect(screen.mentions("Catalog Error") >= 1).toBe(true);
    expect(screen.mentions('Did you mean "sales"?') >= 1).toBe(true);

    expect(screen.mentions("LINE 1") >= 1).toBe(true);
  });

  test("it is an answer rather than a stopped call, so it keeps the settled plate", async () => {
    const stopped = await logRow(
      call("c-typo", { sql: "select * from salez" }, SALES_TYPO),
    );

    const around = platesAround(stopped, 'Did you mean "sales"?');
    expect(around.length).toBe(1);

    const through = await stores();
    const settled = plateHoldingGrid(through);
    expect(settled.length).toBe(1);

    expect(String(around[0]!.element.style.backgroundColor)).toBe(
      String(settled[0]!.element.style.backgroundColor),
    );
  });
});

describe("what the session holds", () => {
  test("the catalog is a query like any other, and is drawn as one", async () => {
    const screen = await logRow(
      call(
        "c-catalog",
        { sql: "select … from duckdb_tables()" },
        SESSION_CATALOG,
      ),
    );

    expect(screen.codeMentions("sales")).toBeGreaterThan(0);
    expect(screen.codeMentions("214873")).toBeGreaterThan(0);
    expect(screen.codeMentions("table_name")).toBeGreaterThan(0);

    expect(screen.mentions("rows not counted")).toBe(0);
    expect(screen.mentions("created")).toBe(0);
  });

  test("its header says what ran and how many rows came back", async () => {
    const screen = await logRow(
      call(
        "c-catalog",
        { sql: "select … from duckdb_tables()" },
        SESSION_CATALOG,
      ),
    );
    expect(screen.says("duckdb_tables()")).toBe(true);
    expect(screen.says("1")).toBe(true);
    expect(screen.says("read")).toBe(true);
  });
});

describe("a write", () => {
  test("its header says it wrote, and carries the statement that names the table", async () => {
    const screen = await logRow(
      call(
        "c-view",
        { sql: "create or replace view last_quarter as …" },
        LAST_QUARTER_VIEW,
      ),
    );

    expect(screen.says("last_quarter")).toBe(true);
    expect(screen.says("write")).toBe(true);
  });
});
