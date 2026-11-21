import { describe, expect, test } from "bun:test";

import { endAnchorOf, jumpTargetRow } from "./listJump";

describe("counting between the points of the conversation", () => {
  const points = [0, 2, 8, 12];

  test("a backward chord takes the point showing, not the one above it", () => {
    expect(jumpTargetRow(points, 9, -1)).toBe(8);
  });

  test("a forward chord takes the next point, and stops at the last", () => {
    expect(jumpTargetRow(points, 9, 1)).toBe(12);
    expect(jumpTargetRow(points, 12, 1)).toBe(12);
  });

  test("counting from the log's end walks back to its last point", () => {
    const rows = 13;
    expect(jumpTargetRow(points, endAnchorOf(rows), -1)).toBe(12);
    expect(jumpTargetRow(points, endAnchorOf(rows), 1)).toBe(12);
    expect(jumpTargetRow(points, 12, -1)).toBe(8);
  });

  test("a log with one point has nowhere to walk", () => {
    expect(jumpTargetRow([], 4, -1)).toBeNull();
  });
});
