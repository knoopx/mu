// The conversion commands, run as snippets: the words a tool answered, read as
// numbers. The math family is shipped beside them on purpose, because the pair is
// what a snippet actually writes — the conversion is worth nothing until a sum runs.
import { describe, expect, test } from "vitest";

import { CONVERSION_COMMANDS } from "./conversions";
import { MATH_COMMANDS } from "./math";
import { SHAPING_COMMANDS } from "./shaping";
import { STRING_COMMANDS } from "./strings";
import { answered, refusedWith } from "../test/snippets";

const here = [
  ...CONVERSION_COMMANDS,
  ...MATH_COMMANDS,
  ...SHAPING_COMMANDS,
  ...STRING_COMMANDS,
];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("words turned into numbers", () => {
  test("a column of words adds up once it has been turned", async () => {
    expect(await ran("[\"12\" \"30\"] | into int | math sum")).toBe(42);
    expect(await ran("[\"1.5\" \"2\"] | into float | math avg")).toBe(1.75);
  });
  test("one word answers one number, and not a row", async () => {
    expect(await ran("\"2024\" | into int")).toBe(2024);
  });
  test("a word with a point in it is refused, and says what reads it", async () => {
    expect(await refused("\"12.5\" | into int")).toContain("has a point in it");
  });
  test("a word that is not a number is refused by what it is", async () => {
    expect(await refused("\"twelve\" | into int")).toContain("is not one");
    // A cell taken out of a row is refused the same way: the word is what it
    // is, wherever it stands. mu has no `[[a, 1]]` table literal, so the row is
    // written as a record.
    expect(await refused("[{a: \"twelve\"}] | get a | into int")).toContain(
      "is not one",
    );
  });
  test("the base is the one the snippet names", async () => {
    expect(await ran("\"ff\" | into int --radix 16")).toBe(255);
    expect(await ran("\"101\" | into int --radix 2")).toBe(5);
    expect(await refused("\"9\" | into int --radix 2")).toContain("base 2");
  });
  test("a float keeps its value and a bool its ones", async () => {
    expect(await ran("3.7 | into int")).toBe(3);
    expect(await ran("true | into int")).toBe(1);
    expect(await ran("\"1e3\" | into float")).toBe(1000);
  });
});

describe("the other conversions", () => {
  test("a number answers words", async () => {
    expect(await ran("42 | into string")).toBe("42");
    expect(await ran("[1 2] | into string | str join \", \"")).toBe("1, 2");
  });
  test("the words a file carries become a bool", async () => {
    expect(await ran("\"yes\" | into bool")).toBe(true);
    expect(await ran("[\"true\" \"off\"] | into bool")).toEqual([true, false]);
    expect(await refused("\"maybe\" | into bool")).toContain("reads a bool");
  });
  test("a record answers its own words", async () => {
    expect(await ran("{a: 1, b: \"two\"} | into string")).toBe("a: 1\nb: two");
  });
  test("nothing to convert is refused, and says where to look", async () => {
    expect(await refused("[] | into int | math sum")).toContain("no rows");
    expect(await refused("into int")).toContain("nothing to convert");
  });
});
