// The format commands: a value as the text of a file, and a file's text as a value.
//
// These are tested as snippets, because the stage that matters is the one in the
// middle: `open x.csv | get size | math sum` only works if `from csv` answers rows of
// numbers and `to csv` writes the same shape back.
import { describe, expect, test } from "vitest";

import { FORMAT_COMMANDS } from "./formats";
import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [...FORMAT_COMMANDS, ...SHAPING_COMMANDS];

const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("rows as delimited text", () => {
  test("to csv writes one header line and one row per record", async () => {
    expect(await ran('[[a, b]; [1, "x,y"]] | to csv')).toBe('a,b\n1,"x,y"');
  });

  test("to tsv cuts on a tab, and needs no quoting for a comma", async () => {
    expect(await ran('[[a, b]; [1, "x,y"]] | to tsv')).toBe("a\tb\n1\tx,y");
  });

  test("a row that carries a list keeps it as JSON in one cell", async () => {
    expect(await ran("[[a]; [{b: 1}]] | to csv")).toBe('a\n"{""b"":1}"');
  });

  test("from csv reads the header as the columns, and a number as a number", async () => {
    expect(await ran('"a,b\\n1,2.5" | from csv')).toEqual([{ a: 1, b: 2.5 }]);
  });

  test("a quoted cell with a separator inside it survives the round trip", async () => {
    expect(await ran('[[a, b]; [1, "x,y"]] | to csv | from csv')).toEqual([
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

describe("rows as words a person reads", () => {
  test("to md draws a Markdown table", async () => {
    expect(await ran("[[a, b]; [1, 2]] | to md")).toBe(
      "| a | b |\n| --- | --- |\n| 1 | 2 |",
    );
  });

  test("to md on rows with no columns answers the value's own words", async () => {
    expect(await ran("[a b] | to md")).toBe("a\nb");
  });

  test("to nuon writes the shape back, quoted where a word would read wrong", async () => {
    expect(await ran('{a: "x y", b: [1 2]} | to nuon')).toBe(
      '{a: "x y", b: [1, 2]}',
    );
    expect(await ran('{a: "1"} | to nuon')).toBe('{a: "1"}');
    expect(await ran("[a b] | to nuon")).toBe("[a, b]");
  });

  test("to json is indented, and one line with --raw", async () => {
    expect(await ran("{a: 1} | to json")).toBe('{\n  "a": 1\n}');
    expect(await ran("{a: 1} | to json --raw")).toBe('{"a":1}');
  });

  test("to text is the value's own words", async () => {
    expect(await ran("{a: 1, b: 2} | to text")).toBe("a: 1\nb: 2");
    expect(await ran("[a b] | to text")).toBe("a\nb");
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
