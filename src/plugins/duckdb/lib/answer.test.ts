import { describe, expect, test } from "bun:test";

import { gridTextOf, queryAnswerOf } from "./answer";
import type { QueryFigure } from "../types";

const query = (over: Partial<QueryFigure>): QueryFigure => ({
  status: "ok",
  sql: "select 1 as n",
  kind: "read",
  columns: [{ name: "n", type: "INTEGER" }],
  rows: [["1"]],
  rowCount: 1,
  handed: 1,
  statements: 1,
  elapsedMs: 3,
  error: "",
  ...over,
});

describe("a query answer", () => {
  test("the text is the grid, and states no figure of the run", () => {
    const text = queryAnswerOf(
      query({ sql: "select * from orders", rowCount: 40, handed: 40 }),
    );
    expect(text).toBe("n\n1");

    expect(text).not.toContain("select * from orders");
    expect(text).not.toContain("ms");
  });

  test("a cut answer states nothing about the rows it left out", () => {
    const text = queryAnswerOf(
      query({ sql: "select * from t", rowCount: 9_812, handed: 40 }),
    );
    expect(text).not.toContain("9812");
    expect(text).not.toContain("more rows");
  });

  test("a table with every row in it says nothing extra either", () => {
    const text = queryAnswerOf(query({ rowCount: 40, handed: 40 }));
    expect(text).not.toContain("of 40");
    expect(text).not.toContain("more rows");
  });

  test("a statement that matched nothing is an answer, not a failure", () => {
    const text = queryAnswerOf(
      query({ rows: [], rowCount: 0, handed: 0, sql: "select 1 where false" }),
    );
    expect(text).toContain("the statement ran and matched nothing");
    expect(text).toContain("select count(*)");
    expect(text).not.toContain("0 of 0 rows");
  });

  test("a write that answers with no rows is a run, not an empty page", () => {
    const text = queryAnswerOf(
      query({
        sql: "create table q1_sales as select 1",
        kind: "write",
        status: "done",
        columns: [],
        rows: [],
        rowCount: 0,
        handed: 0,
      }),
    );
    expect(text).toContain("the statement ran and changed no rows");

    expect(text).not.toContain("create table");
    expect(text).not.toContain("created q1_sales");
  });

  test("a write that changed nothing says so plainly", () => {
    const text = queryAnswerOf(
      query({
        sql: "delete from t where false",
        kind: "write",
        rows: [],
        rowCount: 0,
        handed: 0,
      }),
    );
    expect(text).toContain("the statement ran and changed no rows");
  });

  test("the engine's own words are the error, kept whole and readable", () => {
    const text = queryAnswerOf(
      query({
        status: "failed",
        sql: "select * from nope",
        rows: [],
        rowCount: 0,
        handed: 0,
        error:
          'Catalog Error: Table with name nope does not exist!\nDid you mean "numbers"?\n\nLINE 1: select * from nope',
      }),
    );
    expect(text).toContain(
      "Catalog Error: Table with name nope does not exist!",
    );
    expect(text).toContain('Did you mean "numbers"?');
    expect(text).toContain("LINE 1: select * from nope");
  });

  test("an empty statement is refused before it reaches the engine", () => {
    const text = queryAnswerOf(
      query({
        status: "failed",
        sql: "   ",
        rows: [],
        rowCount: 0,
        handed: 0,
        error: "no statement was given",
      }),
    );
    expect(text).toContain("no statement was given");
  });

  test("an INTERVAL column says what the client cannot carry", () => {
    const text = queryAnswerOf(
      query({
        sql: "select interval '1 day' as d",
        columns: [{ name: "d", type: "INTERVAL" }],
      }),
    );
    expect(text).toContain(
      "an INTERVAL column reaches this client as its months only",
    );
    expect(text).toContain("date_part('day', x)");
  });

  test("more than one statement says which answer the rows are", () => {
    const text = queryAnswerOf(
      query({ sql: "select 1; select 2", statements: 2 }),
    );
    expect(text).toContain("2 statements");
    expect(text).toContain("first result set");
  });

  test("the grid the model reads is the grid the log draws", () => {
    const columns = [
      { name: "name", type: "VARCHAR" },
      { name: "age", type: "BIGINT" },
    ];
    const rows = [
      ["ada", "36"],
      ["grace", "45"],
    ];
    const grid = gridTextOf(columns, rows);
    expect(grid).toMatch(/^name\s+age$/m);
    expect(grid).toMatch(/grace\s+45/);

    expect(grid.indexOf("name")).toBeLessThan(grid.indexOf("ada"));
  });

  test("a figure column runs down one edge, in the text as on the screen", () => {
    const columns = [
      { name: "n", type: "BIGINT" },
      { name: "visits", type: "DOUBLE" },
    ];
    const grid = gridTextOf(columns, [
      ["7", "1.5"],
      ["103", "120.25"],
      ["96", "0.5"],
    ]);

    expect(grid).toBe(
      ["n    visits", "  7     1.5", "103  120.25", " 96     0.5"].join("\n"),
    );
  });

  test("a words column keeps the near edge, where a word is read from", () => {
    const grid = gridTextOf(
      [{ name: "name", type: "VARCHAR" }],
      [["ab"], ["abcd"]],
    );

    expect(grid).toBe("name\nab\nabcd");
  });

  test("a column that mixes figures and words is not pushed onto the far edge", () => {
    const grid = gridTextOf(
      [{ name: "note", type: "VARCHAR" }],
      [["4.7"], ["later"]],
    );

    expect(grid).toBe("note\n4.7\nlater");
  });
});
