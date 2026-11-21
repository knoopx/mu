import { describe, expect, test } from "bun:test";

import { nextPageOf, pageChipOf, pagePhraseOf } from "./paging";

const windowOf = (page: number, pages: number, limit = 20, total = 412) => ({
  page,
  pages,
  limit,
  total,
});

describe("the page a cut stands on", () => {
  test("a match across pages names this one and how many there are", () => {
    expect(pagePhraseOf(windowOf(3, 7))).toBe("3 of 7");
    expect(pageChipOf(windowOf(3, 7))).toBe("3 of 7");
  });

  test("one page says only its own number, and a chip for it says nothing", () => {
    expect(pagePhraseOf(windowOf(1, 1))).toBe("1");
    expect(pageChipOf(windowOf(1, 1))).toBe("");

    expect(pagePhraseOf(windowOf(0, 0))).toBe("1");
    expect(pageChipOf(windowOf(0, 0))).toBe("");
  });
});

describe("the next page", () => {
  test("the line names the figure the next page carries and the width of the match", () => {
    expect(nextPageOf(windowOf(2, 7, 20, 12_400))).toBe(
      "page 2 of 7: ask page=3 for the next 20 of the 12k that matched",
    );
  });

  test("the last page, and a one-page match, suggest no page at all", () => {
    expect(nextPageOf(windowOf(7, 7))).toBe("");
    expect(nextPageOf(windowOf(1, 1))).toBe("");
    expect(nextPageOf(windowOf(1, 0))).toBe("");
  });
});
