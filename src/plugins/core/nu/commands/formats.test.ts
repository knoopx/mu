// The format commands: a file's text as a value.
//
// These are tested as snippets, because the stage that matters is the one in the
// middle: `open x.csv | get size | math sum` only works if `from csv` answers rows
// of numbers. The other direction is not a stage a snippet writes at all — `save`
// turns a value into the shape its file name says — so `writtenOf` is read here
// only to show that the writing did not go missing with the `to` commands.
import { describe, expect, test } from "vitest";
import { FORMAT_COMMANDS, writtenOf } from "./formats";
import { SHAPING_COMMANDS } from "./shaping";
import { listOf, recordOf } from "../lib/values";
import { answered, refusedWith } from "../test/snippets";

const here = [...FORMAT_COMMANDS, ...SHAPING_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("the way in is a name, and the way out is a file", () => {
  test("the format commands are the readers, and no `to` name is one", () => {
    expect(FORMAT_COMMANDS.map((command) => command.name)).toEqual([
      "from json",
      "from csv",
      "from tsv",
    ]);
  });

  test("no `to` name is a command a snippet can write", async () => {
    expect(await refused("{a: 1} | to json")).toContain("json");
    expect(await refused("[1 2] | to text")).toContain("text");
    expect(await refused("[[a]; [1]] | to csv")).toContain("csv");
    expect(await refused("[[a]; [1]] | to nuon")).toContain("nuon");
  });
});

describe("rows read from delimited text", () => {
  test("from csv reads the header as the columns, and a number as a number", async () => {
    expect(await ran('"a,b\\n1,2.5" | from csv')).toEqual([{ a: 1, b: 2.5 }]);
  });

  test("a quoted cell with a separator inside it reads back whole", async () => {
    expect(await ran('"a,b\\n1,\\"x,y\\"" | from csv')).toEqual([
      { a: 1, b: "x,y" },
    ]);
  });

  test("from tsv cuts on a tab", async () => {
    expect(await ran('"a\\tb\\n1\\t2" | from tsv')).toEqual([{ a: 1, b: 2 }]);
  });

  test("a header with an empty column is refused", async () => {
    expect(await refused('"a,\\n1,2" | from csv')).toContain("empty column");
  });

  test("delimited text is read from text, not from a table", async () => {
    expect(await refused("[[a, b]; [1, 2]] | from csv")).toContain(
      "from csv reads text",
    );
  });
});

describe("text back as a value", () => {
  test("from json reads an object, and refuses a value that is not text", async () => {
    expect(await ran('"{\\"a\\": 1}" | from json')).toEqual({ a: 1 });
    expect(await refused("[1 2] | from json")).toContain(
      "from json reads text",
    );
  });
});

describe("the writing `save` does by a file's name", () => {
  test("rows become delimited text, one header line", () => {
    // The value is what `save` hands the writer: an engine value, not a plain
    // object standing in for one.
    expect(writtenOf(listOf([recordOf([["a", 1], ["b", "x,y"]])]), "csv")).toBe(
      'a,b\n1,"x,y"',
    );
    expect(writtenOf(listOf([recordOf([["a", 1]])]), "tsv")).toBe("a\n1");
  });

  test("a value becomes JSON, indented", () => {
    expect(writtenOf(recordOf([["a", 1]]), "json")).toBe('{\n  "a": 1\n}');
  });
});
