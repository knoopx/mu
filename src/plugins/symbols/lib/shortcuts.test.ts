import { describe, expect, test } from "bun:test";

import { levelHints, matchLevelKey, type SymbolsLevel } from "./shortcuts";

const bare = { ctrl: false, shift: false, alt: false, cmd: false };
const held = (ctrl: boolean): typeof bare => ({ ...bare, ctrl });

const LEVELS: SymbolsLevel[] = ["definitions", "file", "references"];

describe("the symbols panel's keys", () => {
  test("ctrl+r reads a definition's references", () => {
    expect(matchLevelKey("definitions", "r", held(true))).toBe("references");
    expect(matchLevelKey("file", "r", held(true))).toBe("references");
  });

  test("a level with no symbol under the cursor takes no references key", () => {
    expect(matchLevelKey("references", "r", held(true))).toBe("");
  });

  test("ctrl+o goes into the file a definition lives in, and not again from inside it", () => {
    expect(matchLevelKey("definitions", "o", held(true))).toBe("file");
    expect(matchLevelKey("file", "o", held(true))).toBe("");
    expect(matchLevelKey("references", "o", held(true))).toBe("");
  });

  test("backspace leaves a level, and only while the panel stands in one", () => {
    expect(matchLevelKey("definitions", "backspace", bare)).toBe("");
    expect(matchLevelKey("file", "backspace", bare)).toBe("back");
    expect(matchLevelKey("references", "backspace", bare)).toBe("back");
  });

  test("no level takes a bare letter, so every letter still narrows the filter", () => {
    for (const level of LEVELS)
      for (const letter of ["r", "o", "f", "b", "e", "s", "d"])
        expect(matchLevelKey(level, letter, bare)).toBe("");
  });

  test("no level takes a letter with alt or shift on it", () => {
    for (const level of LEVELS) {
      expect(matchLevelKey(level, "r", { ...bare, alt: true })).toBe("");
      expect(matchLevelKey(level, "r", { ...bare, shift: true })).toBe("");
    }
  });

  test("the hint line prints one word per key the level takes", () => {
    const words = (level: SymbolsLevel): string[] =>
      levelHints(level).map((shortcut) => shortcut.desc ?? "");
    expect(words("definitions")).toEqual(["refs", "file"]);
    expect(words("file")).toEqual(["refs", "back"]);
    expect(words("references")).toEqual(["back"]);
  });
});
