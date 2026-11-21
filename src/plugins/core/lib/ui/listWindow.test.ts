import { describe, expect, test } from "bun:test";
import { listViewportRows, listWindowOf } from "./listWindow";
import type { NativeRenderer } from "@gpuix/native/host";
import type { PublicInstance } from "@gpuix/react";

const ROW = 24;
const VIEWPORT = 6;
const OVERDRAW = 240;

const held = (
  count: number,
  pin: number,
  rangeStart: number,
  rangeEnd = rangeStart + 1,
  viewportRows = VIEWPORT,
): { from: number; to: number } => {
  const win = listWindowOf({
    count,
    rowHeight: ROW,
    viewportRows,
    rangeStart,
    rangeEnd,
    pin,
    overdrawPx: OVERDRAW,
  });
  return { from: win.windowStart, to: win.windowStart + win.windowCount };
};

const holds = (window: { from: number; to: number }, index: number): boolean =>
  window.from <= index && index < window.to;

describe("the box a list stands in", () => {
  const rowsRead = (height: number | null): number =>
    listViewportRows(
      {
        getListScrollTop: () => (height === null ? null : [0, 0, height]),
      } as unknown as NativeRenderer,
      { current: { id: 7 } as PublicInstance },
      ROW,
    );

  test("it is the layout's height in rows, not a guess", () => {
    expect(rowsRead(144)).toBe(6);

    expect(rowsRead(150)).toBe(7);
  });

  test("a list that has not been laid out yet is measured generously", () => {
    expect(rowsRead(null)).toBeGreaterThan(10);
    expect(
      listViewportRows(
        { getListScrollTop: () => [0, 0, 144] } as unknown as NativeRenderer,
        { current: null },
        ROW,
      ),
    ).toBeGreaterThan(10);
  });
});

describe("the window of a virtual list", () => {
  test("the row the list is on is always mounted", () => {
    const window = held(85, 84, 0);
    expect(holds(window, 84)).toBe(true);
    const stale = held(85, 84, 2);
    expect(holds(stale, 84)).toBe(true);
  });

  test("every row of the box the list reported is mounted", () => {
    const window = held(200, 0, 40, 41);
    for (const index of [40, 41, 45]) expect(holds(window, index)).toBe(true);
  });

  test("the window stops at the ends of the list", () => {
    const top = held(85, 0, 0);
    expect(top.from).toBe(0);
    const bottom = held(85, 84, 79, 85);
    expect(bottom.to).toBeLessThanOrEqual(85);
    expect(holds(bottom, 84)).toBe(true);

    const none = listWindowOf({
      count: 0,
      rowHeight: ROW,
      viewportRows: VIEWPORT,
      rangeStart: 0,
      rangeEnd: 0,
      pin: 0,
      overdrawPx: OVERDRAW,
    });
    expect(none.windowCount).toBe(0);
  });

  test("a list shorter than one window mounts its rows once", () => {
    const window = held(4, 3, 0, 1);
    expect(window.from).toBe(0);
    expect(window.to).toBe(4);
  });

  test("a list that outgrows one window still reaches its tail", () => {
    for (const count of [85, 120, 200]) {
      const window = held(count, count - 1, count - VIEWPORT, count);
      expect(holds(window, count - 1)).toBe(true);
      expect(window.to).toBe(count);
    }
  });

  test("the window stays near the list rather than covering it", () => {
    const window = held(200, 60, 58, 59);
    expect(window.to - window.from).toBeLessThan(60);
  });
});
