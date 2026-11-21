import { describe, expect, test } from "bun:test";

import {
  MARQUEE_MIN_SECONDS,
  MARQUEE_SPEED,
  marqueeOverflow,
  marqueeTravelSeconds,
} from "./marquee";

describe("how far a line runs past its slot", () => {
  test("content that fits asks for no travel", () => {
    expect(marqueeOverflow(120, 200)).toBe(0);
    expect(marqueeOverflow(200, 200)).toBe(0);
  });

  test("content wider than the slot asks for the whole clipped end", () => {
    expect(marqueeOverflow(320, 200)).toBe(120);
  });

  test("a fractional pixel of clipping is still a pixel to show", () => {
    expect(marqueeOverflow(200.4, 200)).toBe(1);
  });
});

describe("how long the crawl takes", () => {
  test("a line that fits does not move, so it takes no time", () => {
    expect(marqueeTravelSeconds(0)).toBe(0);
    expect(marqueeTravelSeconds(-4)).toBe(0);
  });

  test("distance over speed is the crawl, at the marquee's own pace", () => {
    expect(marqueeTravelSeconds(80)).toBe(80 / MARQUEE_SPEED);
  });

  test("a sliver is given the floor rather than a flick", () => {
    expect(marqueeTravelSeconds(1)).toBe(MARQUEE_MIN_SECONDS);
  });
});
