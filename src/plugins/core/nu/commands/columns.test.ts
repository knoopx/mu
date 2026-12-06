// The column commands, run as snippets. Every expected answer here is one
// Nushell states itself: the cases are the `Example` blocks in `rename.rs`,
// `headers.rs` and `move_.rs`, read off those files and written here.
import { describe, expect, test } from "vitest";
import { COLUMN_COMMANDS } from "./columns";
import { answered, refusedWith } from "../test/snippets";

const here = [...COLUMN_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("rename names the columns afresh", () => {
  test("one new name takes the first column", async () => {
    expect(await ran("[[a, b]; [1, 2]] | rename my_column")).toEqual([
      { my_column: 1, b: 2 },
    ]);
  });

  test("as many new names as columns", async () => {
    expect(await ran("[[a, b, c]; [1, 2, 3]] | rename eggs ham bacon")).toEqual([
      { eggs: 1, ham: 2, bacon: 3 },
    ]);
  });

  test("fewer new names than columns leaves the rest", async () => {
    expect(await ran("[[a, b, c]; [1, 2, 3]] | rename eggs")).toEqual([
      { eggs: 1, b: 2, c: 3 },
    ]);
  });

  test("--column changes the columns it names", async () => {
    expect(await ran("[[a, b, c]; [1, 2, 3]] | rename --column {a: ham}")).toEqual([
      { ham: 1, b: 2, c: 3 },
    ]);
  });

  test("a record answers a record, and keeps its shape", async () => {
    expect(await ran("{a: 1, b: 2} | rename x y")).toEqual({ x: 1, y: 2 });
  });

  test("--column names a column the record does not have", async () => {
    await expect(refused("[[a, b]; [1, 2]] | rename --column {z: ham}")).resolves.toContain(
      "cannot rename column",
    );
  });

  test("two columns cannot take one name", async () => {
    await expect(refused("[[a, b]; [1, 2]] | rename same same")).resolves.toContain(
      "both be named",
    );
  });

  test("--column wants a record of old name: new name", async () => {
    await expect(refused("[[a]; [1]] | rename --column 42")).resolves.toContain("record");
  });
});

describe("headers spends the first row on the column names", () => {
  test("the first row's cells become the names", async () => {
    expect(await ran("[[a b c]; [x y z] [1 2 3]] | headers")).toEqual([
      { x: 1, y: 2, z: 3 },
    ]);
  });

  test("a repeated name takes a numeric suffix", async () => {
    expect(await ran("[[a b c]; [x x x] [1 2 3]] | headers")).toEqual([
      { x: 1, x_1: 2, x_2: 3 },
    ]);
  });

  test("an empty cell is named for its place", async () => {
    expect(await ran(`[[a b]; ["" y] [1 2]] | headers`)).toEqual([{ column0: 1, y: 2 }]);
  });

  test("the header row itself is not in the answer", async () => {
    expect(await ran("[[a b]; [x y]] | headers")).toEqual([]);
  });

  test("an empty table has no row to take headers from", async () => {
    await expect(refused("[] | headers")).resolves.toContain("no row");
  });

  test("a cell that is not a name is refused", async () => {
    await expect(refused("[[a]; [[1]]] | headers")).resolves.toContain("not a name");
  });
});

describe("move puts columns somewhere else", () => {
  const table = "[[name value index]; [foo a 1] [bar b 2] [baz c 3]]";

  test("--before puts them ahead of the column it names", async () => {
    expect(await ran(`${table} | move index --before name`)).toEqual([
      { index: 1, name: "foo", value: "a" },
      { index: 2, name: "bar", value: "b" },
      { index: 3, name: "baz", value: "c" },
    ]);
  });

  test("--after puts them behind it, in the order they were named", async () => {
    expect(await ran(`${table} | move value name --after index`)).toEqual([
      { index: 1, value: "a", name: "foo" },
      { index: 2, value: "b", name: "bar" },
      { index: 3, value: "c", name: "baz" },
    ]);
  });

  test("--first and --last take the ends", async () => {
    expect(await ran(`${table} | move index --first`)).toEqual([
      { index: 1, name: "foo", value: "a" },
      { index: 2, name: "bar", value: "b" },
      { index: 3, name: "baz", value: "c" },
    ]);
    expect(await ran(`${table} | move index --last`)).toEqual([
      { name: "foo", value: "a", index: 1 },
      { name: "bar", value: "b", index: 2 },
      { name: "baz", value: "c", index: 3 },
    ]);
  });

  test("a record answers a record, and keeps its shape", async () => {
    expect(await ran("{name: foo, value: a, index: 1} | move name --before index")).toEqual({
      value: "a",
      name: "foo",
      index: 1,
    });
  });

  test("one place, and only one", async () => {
    await expect(refused(`${table} | move index`)).resolves.toContain("place");
    await expect(refused(`${table} | move index --first --last`)).resolves.toContain(
      "single flag",
    );
  });

  test("a column that is not there is refused", async () => {
    await expect(refused(`${table} | move nope --first`)).resolves.toContain("no such column");
  });

  test("a column cannot be moved relative to itself", async () => {
    await expect(refused(`${table} | move name --before name`)).resolves.toContain(
      "relative to itself",
    );
  });
});