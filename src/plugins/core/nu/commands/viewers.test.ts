// `table`: the grid the band draws, asked for as a stage.
import { describe, expect, test } from "vitest";

import { VIEWER_COMMANDS } from "./viewers";
import { SHAPING_COMMANDS } from "./shaping";
import { STRING_COMMANDS } from "./strings";
import { answered } from "../test/snippets";

// A grid asked for as words is only useful if the next stage can cut those words
// up, so the string commands stand beside it here.
const here = [...VIEWER_COMMANDS, ...SHAPING_COMMANDS, ...STRING_COMMANDS];

const ran = (snippet: string) => answered(snippet, here);

describe("a grid asked for by a stage", () => {
  test("rows of records come out aligned, with the columns named", async () => {
    expect(await ran("[[a, b]; [1, 2] [33, 4]] | table")).toBe(
      "a   b\n1   2\n33  4",
    );
  });

  test("the text is a string, so a later stage can cut it up", async () => {
    expect(await ran("[[a, b]; [1, 2]] | table | lines | length")).toBe(2);
  });

  test("rows that are not records answer one per line", async () => {
    expect(await ran("[a b] | table")).toBe("a\nb");
  });

  test("--index puts the row number in front", async () => {
    expect(await ran("[[name]; [a] [b]] | table --index")).toContain("name");
    expect(await ran("[a b] | table --index | lines")).toEqual([
      "index  item",
      "0      a",
      "1      b",
    ]);
  });

  test("--index starts where the snippet says", async () => {
    expect(await ran("[a b] | table --index 1 | lines | get 1")).toBe(
      "1      a",
    );
  });
});
