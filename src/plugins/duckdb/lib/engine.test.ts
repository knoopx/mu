import { fakeDisk, MACHINE_TMP } from "../../../../test/disk";
import { afterAll, describe, expect, test } from "vitest";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";

import { endSession, engineVersion, sessionDatabase } from "./engine";
import { queryAnswerOf } from "./answer";
import { runQuery } from "./query";

const dir = fakeDisk.folder("mu-duckdb");

// DuckDB's engine is WebAssembly bound to the machine's own disk, and the test
// volume is no sight it has. The two tests that prove the engine's file reach
// make their probe files on the machine's temp folder, under names no other
// run takes, and take them away after — the one place a test touches the disk
// the machine runs on.
const machineDisk = createRequire(import.meta.url)("node:fs") as typeof import("node:fs");

const probeFile = (name: string): string =>
  join(
    MACHINE_TMP,
    `mu-duckdb-probe-${String(process.pid)}-${randomBytes(4).toString("hex")}-${name}`,
  );

describe("the engine", () => {
  test("it starts, and names itself", async () => {
    expect(engineVersion()).toBe("");
    await sessionDatabase();
    expect(engineVersion()).toMatch(/^v\d+\.\d+\.\d+/);
  });

  test("a NULL is a NULL, and never the zero an Arrow buffer leaves behind", async () => {
    const figure = await runQuery(
      "select null as n, null as s, 0 as zero, '' as empty",
      undefined,
    );
    expect(figure.status).toBe("ok");
    expect(figure.rows[0]).toEqual(["NULL", "NULL", "0", ""]);
  });

  test("each column is named by DuckDB's own type, not by what Arrow happened to use", async () => {
    const figure = await runQuery(
      [
        "select",
        "  42 as i,",
        "  1::bigint as b,",
        "  'x' as s,",
        "  1.5::double as d,",
        "  true as tf,",
        "  date '2024-02-29' as dd,",
        "  timestamp '2024-02-29 10:00:00' as ts,",
        "  [1,2] as l,",
        "  {'a': 1} as st,",
        "  map {'k': 'v'} as m,",
        "  1.25::decimal(9,2) as dec",
      ].join(" "),
      undefined,
    );
    const named = new Map(figure.columns.map((c) => [c.name, c.type]));
    expect(named.get("i")).toBe("INTEGER");
    expect(named.get("b")).toBe("BIGINT");
    expect(named.get("s")).toBe("VARCHAR");
    expect(named.get("d")).toBe("DOUBLE");
    expect(named.get("tf")).toBe("BOOLEAN");
    expect(named.get("dd")).toBe("DATE");
    expect(named.get("ts")).toBe("TIMESTAMP");
    expect(named.get("l")).toBe("LIST");
    expect(named.get("st")).toBe("STRUCT");
    expect(named.get("m")).toBe("MAP");

    expect(named.get("dec")).toBe("DOUBLE");
  });

  test("a moment reads as a moment, and a nested value reads as its parts", async () => {
    const figure = await runQuery(
      "select timestamp '2024-02-29 10:00:00' as ts, [1,2,3] as l, {'a': 1, 'b': [2]} as st",
      undefined,
    );
    const [ts, list, nested] = figure.rows[0]!;
    expect(ts).toBe("2024-02-29T10:00:00");
    expect(list).toBe("[1, 2, 3]");
    expect(nested).toContain("a: 1");
    expect(nested).toContain("b: [2]");
  });

  test("an INTERVAL keeps only the parts this client can carry, and says so", async () => {
    const figure = await runQuery(
      "select interval '3 month 2 day' as iv",
      undefined,
    );
    expect(figure.columns[0]!.type).toBe("INTERVAL");

    expect(figure.rows[0]![0]).toBe("3 mo");
    const answer = queryAnswerOf(figure);
    expect(answer).toContain(
      "an INTERVAL column reaches this client as its months only",
    );
    expect(answer).toContain("datediff");

    const hours = await runQuery("select interval '5 hours' as iv", undefined);
    expect(hours.rows[0]![0]).toBe("0 mo");
    expect(queryAnswerOf(hours)).toContain(
      "dropped between the engine and here",
    );
  });

  test("the count is what the engine produced and the table is what was carried", async () => {
    const figure = await runQuery("select * from range(500) order by range", 5);
    expect(figure.rowCount).toBe(500);
    expect(figure.handed).toBe(5);
    expect(figure.rows.length).toBe(5);
    expect(figure.rows[0]).toEqual(["0"]);
  });

  test("a write runs, and the engine's own catalog says it ran", async () => {
    const made = await runQuery(
      "create table probe_numbers as select * from range(12)",
      undefined,
    );
    expect(made.kind).toBe("write");

    expect(await catalogNames()).toContain("probe_numbers");

    const away = await runQuery("drop table probe_numbers", undefined);
    expect(away.kind).toBe("write");
    expect(await catalogNames()).not.toContain("probe_numbers");
  });

  test("a batch answers with its first result set, and a write's count is not one", async () => {
    const figure = await runQuery("select 1 as a; select 2 as b", undefined);
    expect(figure.statements).toBe(2);
    expect(figure.columns.map((column) => column.name)).toEqual(["a"]);
    expect(figure.rows).toEqual([["1"]]);

    expect(queryAnswerOf(figure)).toContain("first result set");

    const past = await runQuery(
      "create table probe_batch as select 9 as n; select 8 as m",
      undefined,
    );
    expect(past.rows).toEqual([["8"]]);
  });

  test("a bad statement is a failure that carries the engine's own words", async () => {
    const figure = await runQuery("select * from probe_missing", undefined);
    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("probe_missing");
    expect(figure.error).toContain(
      "Table with name probe_missing does not exist",
    );
  });

  test("a statement of nothing but a comment is answered, not crashed on", async () => {
    const figure = await runQuery("-- a thought, not a statement", undefined);
    expect(["empty", "done", "failed"]).toContain(figure.status);
    expect(figure.rows).toEqual([]);
  });
});

async function catalogNames(): Promise<string[]> {
  const figure = await runQuery(
    `select name from (
       select table_name as name, schema_name, internal from duckdb_tables()
       union all
       select view_name as name, schema_name, internal from duckdb_views()
     )
     where schema_name = 'main' and internal = false
     order by name`,
    undefined,
  );
  expect(figure.status === "ok" || figure.status === "empty").toBe(true);
  return figure.rows.map((row) => row[0] ?? "");
}

describe("a file, read by the engine in SQL", () => {
  test("read_csv_auto makes it a table, with the types the engine chose", async () => {
    const csv = probeFile("people.csv");
    machineDisk.writeFileSync(
      csv,
      "name,age,joined\nada,36,2024-01-02\ngrace,45,2023-06-01\n",
    );
    try {
      const made = await runQuery(
        `create table probe_people as select * from read_csv_auto('${csv}')`,
        undefined,
      );
      expect(made.kind).toBe("write");

      const read = await runQuery(
        "select name from probe_people where age > 40",
        undefined,
      );
      expect(read.rows).toEqual([["grace"]]);

      const typed = await runQuery(
        `select column_name, data_type from duckdb_columns()
       where table_name = 'probe_people'
       order by column_index`,
        undefined,
      );
      expect(typed.rows).toEqual([
        ["name", "VARCHAR"],
        ["age", "BIGINT"],
        ["joined", "DATE"],
      ]);
    } finally {
      machineDisk.rmSync(csv, { force: true });
    }
  });

  test("a file that is not there fails with the engine's own words about the path", async () => {
    const figure = await runQuery(
      `select * from read_csv_auto('${join(dir, "probe_gone.csv")}')`,
      undefined,
    );
    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("probe_gone.csv");
  });

  test("the write side of that reach is real: copy … to puts a file on disk", async () => {
    const out = probeFile("out.csv");
    try {
      const wrote = await runQuery(
        `copy (select 1 as n union all select 2) to '${out}' (header, format csv)`,
        undefined,
      );
      expect(["ok", "done"]).toContain(wrote.status);
      expect(machineDisk.readFileSync(out, "utf8").trim()).toBe("n\n1\n2");
    } finally {
      machineDisk.rmSync(out, { force: true });
    }
  });
});

describe("one database per session", () => {
  test("ending the session takes the tables with it, and the next call starts clean", async () => {
    await runQuery("create table probe_lives_here as select 1 as a", undefined);
    await runQuery(
      "create or replace view probe_looks as select * from probe_lives_here",
      undefined,
    );
    const before = await catalogNames();
    expect(before).toContain("probe_lives_here");

    expect(before).toContain("probe_looks");

    endSession();

    expect(await catalogNames()).toEqual([]);
    const away = await runQuery("select * from probe_lives_here", undefined);
    expect(away.status).toBe("failed");
    expect(away.error).toContain("probe_lives_here");
  });

  afterAll(() => {
    endSession();
  });
});
