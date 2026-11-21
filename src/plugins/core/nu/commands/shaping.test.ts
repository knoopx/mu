// The row-shaping commands, run as snippets: what a snippet puts between the answer a
// command gave and its own last value.
import { describe, expect, test } from "vitest";

import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = SHAPING_COMMANDS;

const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

const rows = "[[name, size]; [app.tsx, 1200] [README.md, 640] [docs, 90]]";

describe("the rows narrowed", () => {
  test("first, last, skip and take", async () => {
    expect(await ran(`${rows} | first | get name`)).toBe("app.tsx");
    expect(await ran(`${rows} | last | get name`)).toBe("docs");
    expect(await ran(`${rows} | first 2 | get name | length`)).toBe(2);
    expect(await ran(`${rows} | skip 1 | get name | length`)).toBe(2);
    expect(await ran(`${rows} | take 1 | get name | length`)).toBe(1);
  });

  test("where keeps the rows a closure keeps", async () => {
    expect(
      await ran(`${rows} | where { |row| $row.size > 500 } | length`),
    ).toBe(2);
  });

  test("where also reads its row-condition form", async () => {
    expect(await ran(`${rows} | where size > 500 | length`)).toBe(2);
    expect(await ran(`${rows} | where name =~ README | get name`)).toEqual([
      "README.md",
    ]);
  });

  test("a column no row carries is refused, and the columns that are there are named", async () => {
    expect(await refused(`${rows} | get wide`)).toContain("no row has a");
    expect(await refused(`${rows} | get wide`)).toContain("name, size");
  });
});

describe("the columns picked", () => {
  test("get answers one column, and a row number on a list", async () => {
    expect(await ran(`${rows} | get size`)).toEqual([1200, 640, 90]);
    expect(await ran("[a b] | get 1")).toBe("b");
    expect(await ran("{a: {b: 5}} | get a.b")).toBe(5);
  });

  test("select keeps words, and refuses a word no row carries", async () => {
    expect(await ran(`${rows} | select name | first`)).toEqual({
      name: "app.tsx",
    });
    expect(await refused(`${rows} | select wide`)).toContain("no row carries");
  });

  test("reject drops words, and columns and values answer the two halves", async () => {
    expect(await ran(`${rows} | reject size | first`)).toEqual({
      name: "app.tsx",
    });
    expect(await ran(`${rows} | columns`)).toEqual(["name", "size"]);
    expect(await ran("{a: 1, b: 2} | values")).toEqual([1, 2]);
  });
});

describe("the rows ordered and repeated", () => {
  test("sort-by orders by a column, and --reverse turns it around", async () => {
    expect(await ran(`${rows} | sort-by size | get name`)).toEqual([
      "docs",
      "README.md",
      "app.tsx",
    ]);
    expect(
      await ran(`${rows} | sort-by size --reverse | first | get name`),
    ).toBe("app.tsx");
  });

  test("sort orders rows on their own, and --reverse turns it around", async () => {
    expect(await ran("[3 1 2] | sort")).toEqual([1, 2, 3]);
    expect(await ran("[3 1 2] | sort --reverse")).toEqual([3, 2, 1]);
  });

  test("uniq, reverse, flatten and each", async () => {
    expect(await ran("[1 1 2] | uniq")).toEqual([1, 2]);
    expect(await ran("[1 2 3] | reverse")).toEqual([3, 2, 1]);
    expect(await ran("[[1 2] [3]] | flatten")).toEqual([1, 2, 3]);
    expect(await ran("[1 2] | each { |n| $n * 2 }")).toEqual([2, 4]);
  });

  test("length counts the rows, and describe names the value", async () => {
    expect(await ran(`${rows} | length`)).toBe(3);
    expect(await ran("{a: 1} | describe")).toBe("record");
    expect(await ran("1 | describe")).toBe("int");
  });
});
