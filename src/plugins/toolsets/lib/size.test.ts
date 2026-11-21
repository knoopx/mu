import { describe, expect, test } from "bun:test";

import { CHARS_PER_TOKEN, sizeFigureOf, tokensOf } from "./size";

describe("a toolset's size", () => {
  test("characters are estimated at four to a token, the session's own estimate", () => {
    expect(CHARS_PER_TOKEN).toBe(4);
    expect(tokensOf(11336)).toBe(2834);
    expect(tokensOf(0)).toBe(0);
  });

  test("a small group states its tokens plainly", () => {
    expect(sizeFigureOf(1360)).toBe("340 tok");
    expect(sizeFigureOf(120)).toBe("30 tok");
  });

  test("a wide group states its tokens in thousands, to one decimal", () => {
    expect(sizeFigureOf(11336)).toBe("2.8k tok");
    expect(sizeFigureOf(10400)).toBe("2.6k tok");
  });

  test("a whole thousand carries no decimal", () => {
    expect(sizeFigureOf(8000)).toBe("2k tok");
    expect(sizeFigureOf(40000)).toBe("10k tok");
  });
});
