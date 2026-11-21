import { describe, expect, test } from "bun:test";
import { bookmarkMark } from "./rowText";

describe("the bookmark mark", () => {
  test("nothing points at this change", () => {
    expect(bookmarkMark([])).toBe("");
  });

  test("one name prints that name", () => {
    expect(bookmarkMark(["main"])).toBe("main");
  });

  test("a few names print beside each other", () => {
    expect(bookmarkMark(["main", "review"])).toBe("main review");
  });

  test("a remote name arrives qualified, and prints as jj named it", () => {
    expect(bookmarkMark(["release", "origin/release"])).toBe(
      "release origin/release",
    );
  });

  test("a crowd counts what is left over instead of running the row off the edge", () => {
    expect(bookmarkMark(["one", "two", "three", "four"])).toBe(
      "one two three +1",
    );
    expect(bookmarkMark(["a", "b", "c", "d", "e", "f"])).toBe("a b c +3");
  });
});
