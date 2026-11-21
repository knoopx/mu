import { describe, expect, test } from "bun:test";

import {
  limitOf,
  limitParam,
  pageOf,
  pageParam,
  queryWordsOf,
} from "./searchParams";

const schemaOf = (
  param: unknown,
): { minimum: number; maximum: number; description: string } =>
  param as { minimum: number; maximum: number; description: string };

describe("limitParam", () => {
  test("it states the unit, the default and the ceiling the plugin passes", () => {
    expect(schemaOf(limitParam("laws", 20, 50)).description).toBe(
      "How many laws to return (default 20, maximum 50)",
    );
  });

  test("it is bounded at one row and at the plugin's own ceiling", () => {
    const limit = schemaOf(limitParam("listings", 12, 40));
    expect(limit.minimum).toBe(1);
    expect(limit.maximum).toBe(40);
  });

  test("a plugin's extra sentence rides on the end of the shared one", () => {
    expect(
      schemaOf(
        limitParam(
          "tracks",
          25,
          100,
          ". The answer names how many the item carried in total.",
        ),
      ).description,
    ).toBe(
      "How many tracks to return (default 25, maximum 100). The answer names how many the item carried in total.",
    );
  });
});

describe("the same bounds, read at the call", () => {
  test("the limit takes the plugin's default, its floor and its ceiling", () => {
    expect(limitOf(undefined, 20, 100)).toBe(20);
    expect(limitOf(Number.NaN, 20, 100)).toBe(20);
    expect(limitOf(5_000, 20, 100)).toBe(100);
    expect(limitOf(-4, 20, 100)).toBe(1);
    expect(limitOf(7.9, 20, 100)).toBe(7);
  });

  test("the page counts from one and stops at the source's own ceiling", () => {
    expect(pageOf(undefined, 10)).toBe(1);
    expect(pageOf(-4, 10)).toBe(1);
    expect(pageOf(999, 10)).toBe(10);
  });

  test("the limit a call is told and the limit the read uses are the same figure", () => {
    const ceiling = 40;
    expect(schemaOf(limitParam("listings", 12, ceiling)).maximum).toBe(
      limitOf(5_000, 12, ceiling),
    );
  });

  test("the words are trimmed and kept inside the length a search takes", () => {
    expect(queryWordsOf("  oat milk  ", 200)).toBe("oat milk");
    expect(queryWordsOf(undefined, 200)).toBe("");
    expect(queryWordsOf("x".repeat(400), 200)).toHaveLength(200);
  });
});

describe("pageParam", () => {
  test("a paged source says its paging the same way everywhere", () => {
    expect(schemaOf(pageParam(10)).description).toBe(
      "Which page of the match to take, counting from 1 (default 1). The answer names the next page worth asking for.",
    );
  });

  test("a source that stops paging early says where it stops", () => {
    const page = schemaOf(
      pageParam(25, "The index answers only the first 500 results of a query."),
    );
    expect(page.description).toContain("first 500 results");
    expect(page.minimum).toBe(1);
    expect(page.maximum).toBe(25);
  });
});
