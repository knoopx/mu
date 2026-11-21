import { describe, expect, test } from "bun:test";

import { buildTheme } from "adwaita-gpuix";

import {
  digitsOf,
  laneHeightOf,
  laneRowHeight,
  LANE_GAP,
  pointBox,
} from "./lane";

const t = buildTheme("nightsky");

describe("the lane's height", () => {
  test("one step is one row, and it carries no rail past itself", () => {
    expect(laneHeightOf(t, 1)).toBe(
      laneRowHeight(t, digitsOf(1), false, false),
    );
    expect(laneHeightOf(t, 1)).toBe(pointBox(t, 1));
  });

  test("two steps are two points and the rail between them, paid on both rows", () => {
    expect(laneHeightOf(t, 2)).toBe(
      2 * pointBox(t, digitsOf(2)) + 2 * LANE_GAP,
    );
  });

  test("the height is the sum of the rows, each at the height it is drawn at", () => {
    const steps = 6;
    const digits = digitsOf(steps);
    let rows = 0;
    for (let at = 0; at < steps; at += 1)
      rows += laneRowHeight(t, digits, at > 0, at < steps - 1);

    expect(laneHeightOf(t, steps)).toBe(rows);
  });

  test("a step added grows the lane by exactly one row's worth", () => {
    for (const steps of [2, 5, 8, 20]) {
      const digits = digitsOf(steps);
      expect(laneHeightOf(t, steps + 1) - laneHeightOf(t, steps)).toBe(
        laneRowHeight(t, digits, true, true),
      );
    }
  });

  test("a plan numbered in two digits is numbered in two digits everywhere", () => {
    expect(digitsOf(100)).toBe(3);
    expect(laneHeightOf(t, 100)).toBe(100 * pointBox(t, 3) + 198 * LANE_GAP);
  });

  test("no plan at all has no height to ask for", () => {
    expect(laneHeightOf(t, 0)).toBe(0);
  });
});

describe("the row heights", () => {
  test("a step with neighbours carries the rail between them", () => {
    const alone = laneRowHeight(t, digitsOf(1), false, false);
    const between = laneRowHeight(t, digitsOf(1), true, true);

    expect(between).toBeGreaterThan(alone);
  });

  test("the lane is the sum of its steps, with nothing priced under the last", () => {
    let sum = 0;
    for (let at = 0; at < 4; at += 1)
      sum += laneRowHeight(t, digitsOf(4), at > 0, at < 3);

    expect(laneHeightOf(t, 4)).toBe(sum);
  });
});
