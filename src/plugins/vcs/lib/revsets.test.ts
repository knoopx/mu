import { describe, expect, test } from "bun:test";
import { REVSETS } from "../constants";
import { revsetCandidates } from "./revsets";

describe("the revset candidates", () => {
  test("an empty field is every revset the plugin knows, and nothing invented", () => {
    const rows = revsetCandidates("");
    expect(rows.map((row) => row.label)).toEqual(REVSETS.map((r) => r.label));
    expect(rows.every((row) => row.custom === false)).toBe(true);
  });

  test("a word filters the list by its label, and the word itself stays offerable", () => {
    const rows = revsetCandidates("head");
    expect(rows[0]?.revset).toBe("visible_heads()");

    expect(rows.at(-1)).toEqual({
      label: "head",
      revset: "head",
      custom: true,
    });
  });

  test("a query matching an expression filters by the expression too", () => {
    const rows = revsetCandidates("visible_");
    expect(rows[0]?.label).toBe("Heads");
  });

  test("a revset no label answers is offered as itself", () => {
    const rows = revsetCandidates("author(knoopx) & mine()");
    const typed = rows.at(-1);
    expect(typed?.revset).toBe("author(knoopx) & mine()");
    expect(typed?.label).toBe("author(knoopx) & mine()");
    expect(typed?.custom).toBe(true);
  });

  test("a revset the plugin already knows is not offered twice", () => {
    for (const def of REVSETS) {
      const rows = revsetCandidates(def.revset);
      expect(rows.filter((row) => row.revset === def.revset)).toHaveLength(1);
      expect(rows.some((row) => row.custom)).toBe(false);
    }
  });

  test("a known label typed exactly is still not a second row", () => {
    const rows = revsetCandidates("Stack");
    expect(rows).toHaveLength(1);
    expect(rows[0].custom).toBe(false);
  });
});
