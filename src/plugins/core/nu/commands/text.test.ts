// The string commands that look inside one piece of text: places, distances, room
// made for a column, and what a pattern holds.
import { describe, expect, test } from "vitest";

import { SHAPING_COMMANDS } from "./shaping";
import { STRING_COMMANDS, TEXT_COMMANDS } from "./strings";
import { answered, refusedWith } from "../test/snippets";

const here = [...TEXT_COMMANDS, ...STRING_COMMANDS, ...SHAPING_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("a place in the text", () => {
  test("a range keeps both of its ends", async () => {
    expect(await ran("\"good nushell\" | str substring 5..11")).toBe("nushell");
    expect(await ran("\"good nushell\" | str substring 0..3")).toBe("good");
    expect(await ran("\"good nushell\" | str substring 5..-2")).toBe("nushel");
  });
  test("rows of text answer rows of cuts", async () => {
    expect(
      await ran("[\"good nushell\" \"hello world\"] | str substring 0..3"),
    ).toEqual(["good", "hell"]);
  });
  test("a range written as words still reads", async () => {
    expect(await ran("\"good nushell\" | str substring \"5..9\"")).toBe("nushe");
  });
  test("a word that is not a range is refused", async () => {
    expect(await refused("\"x\" | str substring four")).toContain("two places");
  });
  test("index-of answers -1 when the word is not there", async () => {
    expect(await ran("\"good nushell\" | str index-of \"n\"")).toBe(5);
    expect(await ran("\"good nushell\" | str index-of \"z\"")).toBe(-1);
    expect(await ran("\"a.b.c\" | str index-of \".\" --all")).toEqual([1, 3]);
    expect(await ran("\"Good\" | str index-of --ignore-case \"g\"")).toBe(0);
  });
});

describe("room, distance, and what a pattern holds", () => {
  test("the pads write into the room and stop at the width", async () => {
    expect(await ran("\"7\" | str lpad \"0\" 3")).toBe("007");
    expect(await ran("\"7\" | str rpad \"0\" 3")).toBe("700");
    expect(await ran("\"1234\" | str lpad \"0\" 3")).toBe("1234");
    expect(await ran("[\"7\" \"8\"] | str lpad \"0\" 2")).toEqual(["07", "08"]);
  });
  test("the room is asked for, and refused when it is not a width", async () => {
    expect(await refused("\"7\" | str lpad \"\" 3")).toContain("into the room");
    expect(await refused("\"7\" | str lpad \"0\" x")).toContain("a width");
  });
  test("distance counts the changes, and reverse turns the row round", async () => {
    expect(await ran("\"kitten\" | str distance \"sitting\"")).toBe(3);
    expect(await ran("\"stressed\" | str reverse")).toBe("desserts");
  });
  test("match answers one row per hit, and a cell per group", async () => {
    expect(await ran("\"a1 b22\" | str match \"([a-z])([0-9]+)\" | length")).toBe(2);
    expect(await ran("\"a1\" | str match \"([a-z])([0-9]+)\" | first | get 0")).toBe("a");
    expect(await ran("\"a1\" | str match \"[a-z]+\" | first | get 0")).toBe("a");
    expect(await ran("\"a1\" | str match \"z\"")).toEqual([]);
  });
});
