// The row and record commands, run as snippets.
import { describe, expect, test } from "vitest";

import { ROW_COMMANDS } from "./rows";
import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [...ROW_COMMANDS, ...SHAPING_COMMANDS];

const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("the rows grow", () => {
  test("append and prepend add one row each", async () => {
    expect(await ran("[1 2] | append 3")).toEqual([1, 2, 3]);
    expect(await ran("[1 2] | prepend 0")).toEqual([0, 1, 2]);
  });

  test("a list appended is one row, not its items", async () => {
    expect(await ran("[1 2] | append [3 4]")).toEqual([1, 2, [3, 4]]);
  });

  test("enumerate puts every row beside its number", async () => {
    expect(await ran("[a b] | enumerate")).toEqual([
      { index: 0, item: "a" },
      { index: 1, item: "b" },
    ]);
  });

  test("zip pairs two lists, two cells to a row", async () => {
    expect(await ran("[10 20] | zip [1 2 3]")).toEqual([
      [10, 1],
      [20, 2],
    ]);
  });

  test("wrap puts each row in a record under one name", async () => {
    expect(await ran("[1 2] | wrap n")).toEqual([{ n: 1 }, { n: 2 }]);
  });
});

describe("the rows are asked a question", () => {
  test("all and any answer a bool", async () => {
    expect(await ran("[2 4] | all { |n| $n > 1 }")).toBe(true);
    expect(await ran("[2 4] | all { |n| $n > 3 }")).toBe(false);
    expect(await ran("[2 4] | any { |n| $n > 3 }")).toBe(true);
    expect(await ran("[2 4] | any { |n| $n > 9 }")).toBe(false);
  });

  test("an empty input keeps everything and keeps nothing", async () => {
    expect(await ran("[] | all { |n| $n > 1 }")).toBe(true);
    expect(await ran("[] | any { |n| $n > 1 }")).toBe(false);
  });

  test("is-empty reads nothing, an empty list, an empty string", async () => {
    expect(await ran("[] | is-empty")).toBe(true);
    expect(await ran("null | is-empty")).toBe(true);
    expect(await ran('"" | is-empty')).toBe(true);
    expect(await ran("[1] | is-empty")).toBe(false);
  });

  test("compact drops the nothing rows, and --empty the empty ones", async () => {
    expect(await ran("[1, null, 2] | compact")).toEqual([1, 2]);
    expect(await ran('[1, null, "", []] | compact --empty')).toEqual([1]);
    expect(await ran("{a: 1, b: null} | compact")).toEqual({ a: 1 });
  });
});

describe("the rows fold", () => {
  test("reduce takes the row, then the value so far", async () => {
    expect(await ran("[1 2 3] | reduce { |it, acc| $acc + $it }")).toBe(6);
    expect(
      await ran("[1 2 3] | reduce --fold 10 { |it, acc| $acc + $it }"),
    ).toBe(16);
  });

  test("uniq-by keeps the first row under each key", async () => {
    expect(
      await ran("[{k: a, n: 1} {k: b, n: 2} {k: a, n: 3}] | uniq-by k | get n"),
    ).toEqual([1, 2]);
  });

  test("group-by answers the rows under a column's value", async () => {
    expect(
      await ran("[{k: a, n: 1} {k: b, n: 2} {k: a, n: 3}] | group-by k"),
    ).toEqual({
      a: [
        { k: "a", n: 1 },
        { k: "a", n: 3 },
      ],
      b: [{ k: "b", n: 2 }],
    });
  });

  test("a closure groups as well as a column", async () => {
    expect(await ran("[1 2 3 4] | group-by { |n| $n < 3 }")).toEqual({
      true: [1, 2],
      false: [3, 4],
    });
  });

  test("reduce with nothing to fold says so", async () => {
    expect(await refused("[] | reduce { |it, acc| $acc + $it }")).toContain(
      "no rows to fold",
    );
  });
});

describe("the columns are written", () => {
  test("insert adds a column where there was none", async () => {
    expect(await ran("[{a: 1}] | insert b 2")).toEqual([{ a: 1, b: 2 }]);
    expect(await ran("{a: 1} | insert b 2")).toEqual({ a: 1, b: 2 });
  });

  test("insert and update run a closure over the row", async () => {
    expect(await ran("[{a: 1}] | insert b { |row| $row.a + 1 }")).toEqual([
      { a: 1, b: 2 },
    ]);
    expect(await ran("[{a: 1}] | update a { |row| $row.a * 3 }")).toEqual([
      { a: 3 },
    ]);
  });

  test("update refuses a column no record holds, and names the ones it does", async () => {
    expect(await refused("{a: 1} | update z 5")).toContain("no record column");
    expect(await refused("{a: 1} | update z 5")).toContain(
      "the columns are: a",
    );
  });

  test("upsert writes the column whether or not the row had it", async () => {
    expect(await ran("[{a: 1}] | upsert a 9 | get a")).toEqual([9]);
    expect(await ran("[{a: 1}] | upsert b 9 | get b")).toEqual([9]);
  });
});

describe("a record walked, and a shape turned over", () => {
  test("items walks a record with its keys beside its values", async () => {
    expect(await ran("{a: 1, b: 2} | items { |k, v| $k }")).toEqual(["a", "b"]);
    expect(await ran("{a: 1, b: 2} | items { |k, v| $v * 2 }")).toEqual([2, 4]);
  });

  test("items refuses a value that is not a record", async () => {
    expect(await refused("[1 2] | items { |k, v| $k }")).toContain(
      "items reads a record",
    );
  });

  test("transpose turns a record into two-cell rows", async () => {
    expect(await ran("{a: 1, b: 2} | transpose")).toEqual([
      { column0: "a", column1: 1 },
      { column0: "b", column1: 2 },
    ]);
  });

  test("transpose makes every column a row that names itself", async () => {
    expect(
      await ran("[[name, size]; [wide, 10] [tall, 4]] | transpose"),
    ).toEqual([
      { column0: "name", column1: "wide", column2: "tall" },
      { column0: "size", column1: 10, column2: 4 },
    ]);
  });

  test("transpose --header-row names the new columns by the first column", async () => {
    expect(
      await ran("[[a, b]; [c, d] [1, 2]] | transpose --header-row"),
    ).toEqual([{ c: "d", "1": 2 }]);
  });

  test("transpose takes the names it is asked for", async () => {
    expect(await ran("{a: 1, b: 2} | transpose name body")).toEqual([
      { name: "a", body: 1 },
      { name: "b", body: 2 },
    ]);
    // A column past the words given keeps Nushell's own numbering.
    expect(
      await ran("[[name, size]; [wide, 10] [tall, 4]] | transpose column"),
    ).toEqual([
      { column: "name", column1: "wide", column2: "tall" },
      { column: "size", column1: 10, column2: 4 },
    ]);
  });
});

describe("nothing answered over", () => {
  test("unwrap refuses nothing, and --default answers for it", async () => {
    expect(await ran("5 | unwrap")).toBe(5);
    expect(await ran("null | unwrap --default 0")).toBe(0);
    expect(await ran("[1, null] | unwrap --default 0")).toEqual([1, 0]);
    expect(await refused("null | unwrap")).toContain("a row that is nothing");
  });

  test("default fills the nothing rows with a word of yours", async () => {
    expect(await ran("null | default none")).toBe("none");
    expect(await ran("[1, null] | default 7")).toEqual([1, 7]);
  });

  test("a command that wants a value says so", async () => {
    expect(await refused("[] | default")).toContain("default wants a value");
  });
});
