import { describe, expect, test } from "bun:test";
import {
  contextFraction,
  contextRing,
  meterInk,
  meterStops,
  usableContext,
  type MeterInks,
} from "./pills";

const INKS: MeterInks = {
  success: "#a5ff90",
  warning: "#fad000",
  destructive: "#ff6262",
};

const RESERVE = 16_384;

const clearOf = (hex: string): string => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0)`;
};

describe("the room the ring is measured across", () => {
  test("is the window minus what pi holds back", () => {
    expect(usableContext(65_536, RESERVE)).toBe(49_152);
  });

  test("is the whole window when nothing is held back", () => {
    expect(usableContext(65_536, 0)).toBe(65_536);
  });

  test("fills up at the line pi compacts on, not at a third of the way there", () => {
    expect(contextFraction(49_152, 65_536, RESERVE)).toBe(1);
    expect(contextFraction(24_576, 65_536, RESERVE)).toBeCloseTo(0.5, 6);
  });

  test("measures a 32k model the same way, where the raw window tops out at a half", () => {
    expect(contextFraction(16_384, 32_768, RESERVE)).toBe(1);

    expect(contextFraction(16_384, 32_768)).toBeCloseTo(0.5, 6);
  });

  test("never runs past its end, and never reads a negative spend", () => {
    expect(contextFraction(90_000, 65_536, RESERVE)).toBe(1);
    expect(contextFraction(-100, 65_536, RESERVE)).toBe(0);
  });

  test("says a window that is entirely reserve has no room, and claims nothing about an empty session", () => {
    expect(contextFraction(1_000, 8_192, RESERVE)).toBe(1);
    expect(contextFraction(0, 8_192, RESERVE)).toBe(0);
  });
});

describe("the ink of a meter", () => {
  test("stays green while there is room to spare", () => {
    expect(meterInk(0.3, INKS)).toBe(INKS.success);
  });

  test("is wholly yellow at the halfway line", () => {
    expect(meterInk(0.55, INKS)).toBe(INKS.warning);
  });

  test("blends on the way rather than flipping on one frame", () => {
    for (const spent of [0.45, 0.7]) {
      expect(meterInk(spent, INKS)).not.toBe(INKS.success);
      expect(meterInk(spent, INKS)).not.toBe(INKS.warning);
      expect(meterInk(spent, INKS)).not.toBe(INKS.destructive);
    }
  });

  test("is the theme's red by four fifths of the room, and stays red to the end of the line", () => {
    expect(meterInk(0.8, INKS)).toBe(INKS.destructive);
    expect(meterInk(0.9, INKS)).toBe(INKS.destructive);
    expect(meterInk(1, INKS)).toBe(INKS.destructive);
  });

  test("never runs past the end of the ramp on a spend that does", () => {
    expect(meterInk(1.6, INKS)).toBe(INKS.destructive);
  });
});

describe("the ring's two bands", () => {
  test("paint nothing when nothing has been spent", () => {
    expect(contextRing(INKS, 0)).toBeNull();
  });

  test("take the ink in at the start and let it out at the head", () => {
    const ring = contextRing(INKS, 0.7);
    expect(ring).not.toBeNull();
    const ink = meterInk(0.7, INKS);

    expect(ring!.lead.angle).toBe(90);
    expect(ring!.lead.stops[0]!.position).toBe(0);
    expect(ring!.lead.stops[0]!.color).toBe(clearOf(ink));
    expect(ring!.lead.stops[1]!.position).toBe(1);
    expect(ring!.lead.stops[1]!.color).toBe(ink);

    expect(ring!.body.angle).toBe(90);
    expect(ring!.body.stops[0]!.color).toBe(ink);
    expect(ring!.body.stops[1]!.color).toBe(clearOf(ink));
    expect(ring!.body.stops[0]!.position).toBeLessThan(
      ring!.body.stops[1]!.position,
    );
  });

  test("leads with the ink the meter is wearing, not the one it started with", () => {
    for (const spent of [0.2, 0.62, 0.95]) {
      const ring = contextRing(INKS, spent)!;
      expect(ring.lead.stops[1]!.color).toBe(ring.body.stops[0]!.color);
      expect(ring.lead.stops[1]!.color).toBe(meterInk(spent, INKS));
    }
  });
});

describe("a full ring", () => {
  test("closes the whole line in one solid ink, so the finish line is painted", () => {
    const [head, tail] = meterStops(INKS, 1);
    expect(head.color).toBe(INKS.destructive);
    expect(tail.color).toBe(INKS.destructive);
    expect(head.position).toBe(0);
    expect(tail.position).toBe(1);
  });

  test("paints nothing when the context is empty", () => {
    const [head, tail] = meterStops(INKS, 0);
    expect(head.position).toBe(0);
    expect(tail.position).toBe(1);
    for (const stop of [head, tail]) {
      expect(stop.color).toMatch(/^rgba\(\d+,\d+,\d+,0\)$/);
    }
  });

  test("keeps a distinct pair of stops part-way along, and fades only its head", () => {
    const [head, tail] = meterStops(INKS, 0.4);
    expect(head.position).toBeCloseTo(0.3, 6);
    expect(tail.position).toBeCloseTo(0.4, 6);
    expect(head.color).toBe(meterInk(0.4, INKS));
  });
});
