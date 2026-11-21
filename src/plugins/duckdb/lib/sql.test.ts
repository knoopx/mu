import { describe, expect, test } from "bun:test";

import { statementKindOf, statementPartsOf } from "./sql";

describe("what a call holds", () => {
  test("one statement is one part", () => {
    expect(statementPartsOf("select 1")).toEqual(["select 1"]);
  });

  test("a semicolon splits, and a trailing one does not invent an empty statement", () => {
    expect(statementPartsOf("select 1; select 2;")).toEqual([
      "select 1",
      " select 2",
    ]);
  });

  test("a semicolon inside a string or a quoted name is part of the text", () => {
    expect(statementPartsOf("select 'a;b' as x")).toEqual([
      "select 'a;b' as x",
    ]);
    expect(statementPartsOf('select "we;ird" as x')).toEqual([
      'select "we;ird" as x',
    ]);
  });

  test("a semicolon inside a comment is not a statement break", () => {
    expect(statementPartsOf("select 1 -- up to here; not a break\n")).toEqual([
      "select 1 ",
    ]);
    expect(statementPartsOf("/* a; break */ select 2")).toEqual([" select 2"]);
  });

  test("a call of nothing but comments has no parts", () => {
    expect(statementPartsOf("-- only a thought")).toEqual([]);
  });
});

describe("what a call is claimed to do", () => {
  test("a read is a read", () => {
    for (const sql of [
      "select 1",
      "  SELECT * FROM t",
      "with x as (select 1) select * from x",
      "table t",
      "(select 1)",
      "values (1,2)",
      "describe select 1",
    ]) {
      expect(statementKindOf(sql)).toBe("read");
    }
  });

  test("the engine can be changed, and that is said", () => {
    for (const sql of [
      "create table t (a int)",
      "CREATE OR REPLACE VIEW v AS SELECT 1",
      "drop table t",
      "insert into t values (1)",
      "update t set a = 1",
      "delete from t",
      "alter table t add column b int",
      "copy t to 'x.parquet'",
      "install spatial",
      "load spatial",
      "attach 'x.db' as x",
      "detach x",
      "vacuum",
      "checkpoint",
      "begin",
      "commit",
    ]) {
      expect(statementKindOf(sql)).toBe("write");
    }
  });

  test("a comment before the first word is not the first word", () => {
    expect(statementKindOf("-- why\nselect 1")).toBe("read");
    expect(statementKindOf("/* why */ drop table t")).toBe("write");
  });

  test("a word the plugin has no rule for is neither read nor write", () => {
    expect(statementKindOf("magic machine go brrr")).toBe("other");
    expect(statementKindOf("")).toBe("other");
  });

  test("a call is a write if any statement in it is", () => {
    expect(statementKindOf("select 1; drop table t; select 2")).toBe("write");
    expect(statementKindOf("select 1; select 2")).toBe("read");
  });
});
