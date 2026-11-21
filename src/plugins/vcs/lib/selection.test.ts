import { describe, expect, test } from "bun:test";
import type { Change } from "adwaita-gpuix";
import { cursorAfterRefresh } from "./selection";

const change = (change_id: string, over: Partial<Change> = {}): Change => ({
  change_id,
  commit_id: `c-${change_id}`,
  description: "",
  author: "knoopx",
  timestamp: "2026-11-12 18:22:05 +01:00",
  immutable: false,
  empty: false,
  has_conflicts: false,
  parents: [],
  ...over,
});

const STACK: Change[] = [
  change("vmzykwrvqqwnpwuv", { empty: true }),
  change("qlkrltnwrqpuusxz"),
  change("smwkzyyyyrpskluz"),
];

const at = (sel: number) => ({ allChanges: STACK, sel });

describe("the change stack's cursor", () => {
  test("a squash of the working copy stands on the change that took its content", () => {
    const after = cursorAfterRefresh(at(0), STACK, STACK[1].change_id);
    expect(after).toBe(1);
  });

  test("a squash of a commit stands on its parent, which is a row lower down", () => {
    const after = cursorAfterRefresh(
      at(1),
      [STACK[0], STACK[2]],
      STACK[2].change_id,
    );
    expect(after).toBe(1);
  });

  test("a write that names nothing keeps the cursor on its own change, not its row", () => {
    const reordered = [STACK[0], STACK[2], STACK[1]];
    expect(cursorAfterRefresh(at(2), reordered)).toBe(1);
  });

  test("a change the stack no longer holds leaves the cursor on its row", () => {
    const after = cursorAfterRefresh(at(1), [STACK[0], STACK[2]]);
    expect(after).toBe(1);
  });

  test("a cursor on the last row is clamped when that row goes", () => {
    expect(cursorAfterRefresh(at(2), [STACK[0], STACK[1]])).toBe(1);
  });

  test("a change the revset does not hold is refused, not jumped to", () => {
    const after = cursorAfterRefresh(
      at(1),
      [STACK[0], STACK[2]],
      "zzzzzzzzzzzzzzzz",
    );
    expect(after).toBe(1);
  });

  test("an empty list holds no cursor", () => {
    expect(cursorAfterRefresh(at(0), [])).toBe(0);
  });
});
