// The string commands, run as snippets: the ones that turn a tool's text into rows.
import { describe, expect, test } from "vitest";

import { STRING_COMMANDS } from "./strings";
import { MATH_COMMANDS } from "./math";
import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [...STRING_COMMANDS, ...SHAPING_COMMANDS, ...MATH_COMMANDS];

const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("text becomes rows", () => {
  test("lines reads one row per line, and drops the empty last one", async () => {
    expect(await ran('"one\\ntwo\\n" | lines')).toEqual(["one", "two"]);
  });

  test("lines over several strings reads them one after another", async () => {
    expect(await ran('["a\\nb" "c"] | lines | length')).toBe(3);
  });

  test("split row cuts at a separator", async () => {
    expect(await ran('"a:b:c" | split row ":"')).toEqual(["a", "b", "c"]);
  });

  test("split column names the columns it makes", async () => {
    expect(await ran('"a,b" | split column ","')).toEqual([
      { column0: "a", column1: "b" },
    ]);
  });

  test("a command that cuts says what it cuts at", async () => {
    expect(await refused('"a,b" | split row')).toContain("split row wants");
    expect(await refused('"a,b" | split row ""')).toContain(
      "cuts at something",
    );
  });

  test("text that is not text is refused as what it is", async () => {
    expect(await refused("[[a, b]; [1, 2]] | lines")).toContain(
      "lines reads text",
    );
    expect(await refused("[[a, b]; [1, 2]] | lines")).toContain("with get");
  });
});

describe("rows become text", () => {
  test("str join puts a separator between the rows", async () => {
    expect(await ran('[a b] | str join ", "')).toBe("a, b");
    expect(await ran("[1 2] | str join")).toBe("12");
  });

  test("str join reads the numbers a math stage answered", async () => {
    expect(await ran('[1 2] | math avg | str join ","')).toBe("1.5");
  });
});

describe("a string asked a question", () => {
  test("str contains, starts-with and ends-with answer a bool", async () => {
    expect(await ran('"readme.md" | str contains "read"')).toBe(true);
    expect(await ran('"readme.md" | str starts-with "re"')).toBe(true);
    expect(await ran('"readme.md" | str ends-with ".md"')).toBe(true);
  });

  test("--ignore-case reads the letters as they come", async () => {
    expect(await ran('"Readme" | str contains "read"')).toBe(false);
    expect(await ran('"Readme" | str contains -i "read"')).toBe(true);
    expect(await ran('"Readme" | str starts-with -i "read"')).toBe(true);
  });

  test("a bool asked of a list of strings answers one per row", async () => {
    expect(await ran('[a.md b.txt] | str ends-with ".md"')).toEqual([
      true,
      false,
    ]);
  });

  test("str length counts characters, not bytes", async () => {
    expect(await ran('"abc" | str length')).toBe(3);
    expect(await ran('["ab" "abc"] | str length')).toEqual([2, 3]);
  });
});

describe("text written over", () => {
  test("str replace changes the first place, and --all every place", async () => {
    expect(await ran('"a-b-c" | str replace "-" "_"')).toBe("a_b-c");
    expect(await ran('"a-b-c" | str replace -a "-" "_"')).toBe("a_b_c");
  });

  test("--regex reads the words to find as a pattern", async () => {
    // One place, unless --all says every place — with a pattern or without one.
    expect(await ran('"a1b2" | str replace -r "[0-9]" "#"')).toBe("a#b2");
    expect(await ran('"a1b2" | str replace -r -a "[0-9]" "#"')).toBe("a#b#");
  });

  test("a pattern that does not read is refused as a pattern", async () => {
    expect(await refused('"a" | str replace -r "(" "x"')).toContain(
      "does not read",
    );
  });

  test("str upcase and str downcase", async () => {
    expect(await ran('"Read Me" | str upcase')).toBe("READ ME");
    expect(await ran('"Read Me" | str downcase')).toBe("read me");
  });

  test("str trims the whitespace, or the character asked for", async () => {
    expect(await ran('"  x  " | str trim')).toBe("x");
    expect(await ran('"--x--" | str trim --char "-"')).toBe("x");
  });
});
