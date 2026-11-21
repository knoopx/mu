import { describe, expect, test } from "bun:test";

import { buildTheme } from "adwaita-gpuix";

import {
  pictureFitOf,
  picturePageOf,
  type PictureBoxBudget,
} from "./pictureBox";

const t = buildTheme("nightsky", null);

const PAGE = picturePageOf(1280, t, 320);

const MAP: PictureBoxBudget = {
  floorWidth: 720,
  maxHeight: 800,
  upscale: 1.5,
};

const DIAGRAM: PictureBoxBudget = {
  floorWidth: 640,
  maxHeight: 420,
  upscale: 1.5,
};

describe("the page a picture is given", () => {
  test("is the window less the log's insets, never a fixed width", () => {
    expect(PAGE).toBe(1280 - 56 * 2 - t.space.sm * 2);
    expect(picturePageOf(1920, t, 320)).toBeGreaterThan(PAGE);
  });

  test("is the floor for the frame with no window measured yet", () => {
    expect(picturePageOf(undefined, t, 640)).toBe(640);
  });
});

describe("the fit", () => {
  test("a landscape canvas is blown up to the row's own width", () => {
    const fit = pictureFitOf(768, 512, MAP, PAGE);
    expect(fit.w).toBe(PAGE);
    expect(fit.scale).toBe(PAGE / 768);

    expect(fit.h).toBe(Math.round(512 * fit.scale));
    expect(fit.h).toBeLessThanOrEqual(MAP.maxHeight);
  });

  test("a canvas wider than the row is shrunk into it and no further", () => {
    const fit = pictureFitOf(1900, 500, MAP, PAGE);
    expect(fit.w).toBe(PAGE);
    expect(fit.scale).toBeLessThan(1);
  });

  test("the height binds for a tall canvas, and that picture is opened to be read", () => {
    const fit = pictureFitOf(768, 1200, DIAGRAM, PAGE);
    expect(fit.h).toBe(DIAGRAM.maxHeight);
    expect(fit.w).toBeLessThan(PAGE);
  });

  test("the blow-up cap holds at a window wider than the picture's ink can carry", () => {
    const fit = pictureFitOf(768, 512, MAP, picturePageOf(2400, t, 320));
    expect(fit.scale).toBe(MAP.upscale);
  });

  test("a canvas of nothing draws nothing", () => {
    expect(pictureFitOf(0, 0, MAP, PAGE)).toEqual({ w: 0, h: 0, scale: 1 });
  });
});
