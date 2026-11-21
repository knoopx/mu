import { describe, expect, test } from "bun:test";

import { applyEdits, edit, wholeLine } from "./edits";

const SOURCE = "const alpha = 1;\nconst beta = alpha + 1;\n";

// Offsets are counted off the source rather than typed in, so a test says what
// it means about a spelling and not about an arithmetic.
const at = (word: string, from = 0): number => {
  const found = SOURCE.indexOf(word, from);
  return found;
};

const alpha = at("alpha");
const secondAlpha = at("alpha", alpha + 1);
const statement = at("const beta");

describe("applying byte ranges", () => {
  test("disjoint ranges are applied in one pass", () => {
    const made = applyEdits(SOURCE, [
      edit(alpha, alpha + 5, "one", "the name"),
      edit(secondAlpha, secondAlpha + 5, "one", "the same name again"),
    ]);

    expect(made.ok).toBe(true);
    if (made.ok) {
      expect(made.text).toBe("const one = 1;\nconst beta = one + 1;\n");
      expect(made.applied).toBe(2);
    }
  });

  test("two ranges standing on the same text are refused, and named", () => {
    const made = applyEdits(SOURCE, [
      edit(alpha, alpha + 5, "one", "the name"),
      edit(alpha + 2, alpha + 7, "two", "the same name, one place over"),
    ]);

    expect(made.ok).toBe(false);
    if (!made.ok)
      expect(made.error).toContain("two changes stand on the same text");
  });

  test("an edit that would write what is already there is not counted", () => {
    const made = applyEdits(SOURCE, [
      edit(alpha, alpha + 5, "alpha", "no change at all"),
    ]);

    expect(made.ok).toBe(true);
    if (made.ok) {
      expect(made.text).toBe(SOURCE);
      expect(made.applied).toBe(0);
    }
  });

  test("an insertion is a range with nothing in it", () => {
    const made = applyEdits(SOURCE, [edit(0, 0, "// up front\n", "a line")]);

    expect(made.ok).toBe(true);
    if (made.ok)
      expect(made.text.startsWith("// up front\nconst alpha")).toBe(true);
  });

  test("a whole line goes out, indent and line break with it", () => {
    const place = wholeLine(SOURCE, {
      start: statement,
      end: statement + "const beta = alpha + 1;".length,
    });

    expect(SOURCE.slice(place.start, place.end)).toBe(
      "const beta = alpha + 1;\n",
    );
  });
});
