import type { AdwaitaTheme } from "adwaita-gpuix";

import {
  monoTextWidth,
  ROW_DETAIL,
  STATE_GLYPH,
} from "../../core/lib/ui/tokens";

export const LANE_WIDTH = 2;

export const LANE_GAP = 4;

export const POINT_PAD = 2;

export const POINT_RING = 1;

const MAX_DIGITS = 3;

export function pointOuter(
  t: AdwaitaTheme,
  digits: number = MAX_DIGITS,
): number {
  const raw =
    Math.max(t.type[ROW_DETAIL], monoTextWidth(t, digits, t.type[ROW_DETAIL])) +
    (POINT_PAD + POINT_RING) * 2;
  return raw % 2 === 0 ? raw : raw + 1;
}

export const pointBox = (
  t: AdwaitaTheme,
  digits: number = MAX_DIGITS,
): number => pointOuter(t, digits) - POINT_RING * 2;

export const laneColumn = (
  t: AdwaitaTheme,
  digits: number = MAX_DIGITS,
): number => Math.max(pointOuter(t, digits), STATE_GLYPH);

export function laneRowHeight(
  t: AdwaitaTheme,
  digits: number,
  above: boolean,
  below: boolean,
): number {
  return pointBox(t, digits) + (above ? LANE_GAP : 0) + (below ? LANE_GAP : 0);
}

export const digitsOf = (steps: number): number =>
  String(Math.max(1, steps)).length;

export function laneHeightOf(t: AdwaitaTheme, steps: number): number {
  const digits = digitsOf(steps);
  let height = 0;
  for (let at = 0; at < steps; at += 1)
    height += laneRowHeight(t, digits, at > 0, at < steps - 1);
  return height;
}
