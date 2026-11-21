import { expect } from "bun:test";
import { TALL, frame, screenTest, window } from "./rig";
import { SQL_LAB_ITEMS } from "../src/plugins/duckdb/test/fixtures/sql-lab";

screenTest(
  "a database per conversation: a CSV read into a table, answered as a grid",
  async () => {
    const screen = await window({ items: SQL_LAB_ITEMS }, TALL);

    expect(screen.says("read_csv_auto")).toBe(true);
    expect(screen.says("50 of 214")).toBe(true);
    expect(screen.words().length).toBeGreaterThan(60);
    await frame("queries", screen, TALL);
  },
);
