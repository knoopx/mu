import { describe, expect, test } from "bun:test";

import type { NativeRenderer } from "@gpuix/native/host";
import type { PublicInstance } from "@gpuix/react";
import { logStandsAtEnd, type Box } from "./logEnd";

const PAGE = 1;
const TAIL = 2;

// The page box the log scrolls in: 646px of window, from y 40 to y 686.
const page = (at: number, height = 646): Box => ({ y: at, height });

const rendererOf = (boxes: Record<number, Box | null>): NativeRenderer =>
  ({
    getElementBounds: (id: number) => boxes[id] ?? null,
  }) as unknown as NativeRenderer;

const element = (id: number): { current: PublicInstance | null } =>
  ({ current: { id } }) as { current: PublicInstance | null };

const stands = (pageBox: Box | null, tailBox: Box | null): boolean =>
  logStandsAtEnd(
    rendererOf({ [PAGE]: pageBox, [TAIL]: tailBox }),
    element(PAGE),
    element(TAIL),
  );

describe("where the log stands", () => {
  test("its last row sits flush with the bottom of the page", () => {
    expect(stands(page(40), { y: 685, height: 1 })).toBe(true);
  });

  test("a log shorter than the page ends above the bottom edge", () => {
    expect(stands(page(40), { y: 210, height: 1 })).toBe(true);
  });

  test("the page stands above the end while the tail hangs below it", () => {
    expect(stands(page(40), { y: 900, height: 1 })).toBe(false);
  });

  test("a last row taller than the page leaves the end by its bottom edge", () => {
    // The row is painted and runs past the bottom edge: the probe with it.
    expect(stands(page(40), { y: 690, height: 1 })).toBe(false);
  });

  test("a scroll that stops a couple of pixels short is still the end", () => {
    expect(stands(page(40), { y: 686, height: 1 })).toBe(true);
    expect(stands(page(40), { y: 700, height: 1 })).toBe(false);
  });

  test("a tail the page has not painted stands off the end", () => {
    expect(stands(page(40), null)).toBe(false);
  });

  test("before anything is painted the log opens at its end", () => {
    expect(stands(null, null)).toBe(true);
  });

  test("a log with no probe yet stands at its end", () => {
    expect(
      logStandsAtEnd(rendererOf({ [PAGE]: page(40) }), element(PAGE), {
        current: null,
      }),
    ).toBe(true);
  });
});
