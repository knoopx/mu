import { FALLBACK_PAGE_ROWS, PANEL_LIST_CAP } from "../constants";
import type { NavDirection } from "../types";

// A pane draws at most PANEL_LIST_CAP rows, so a cursor that stood past them
// would select a row no one can see. Every count the keys move over is cut to
// what the pane paints.
export function shownRows(count: number): number {
  return Math.min(count, PANEL_LIST_CAP);
}

function navDelta(direction: NavDirection, pageRows: number): number {
  switch (direction) {
    case "up":
      return -1;
    case "pageUp":
      return -Math.max(1, pageRows);
    case "pageDown":
      return Math.max(1, pageRows);
    default:
      return 1;
  }
}

export function navIndex(
  current: number,
  itemCount: number,
  direction: NavDirection,
  pageRows: number = FALLBACK_PAGE_ROWS,
): number {
  const maxIndex = shownRows(itemCount) - 1;
  if (maxIndex < 0) return 0;
  return Math.max(
    0,
    Math.min(maxIndex, current + navDelta(direction, pageRows)),
  );
}

// The row `end` stands on: the last one the pane draws, never one cut off it.
// A pane with no rows still answers row zero, and its keys check the count
// before they move the cursor.
export function lastIndex(count: number): number {
  return Math.max(0, shownRows(count) - 1);
}

export function navDirectionOf(id: string): NavDirection | null {
  switch (id) {
    case "up":
      return "up";
    case "down":
      return "down";
    case "page-up":
      return "pageUp";
    case "page-down":
      return "pageDown";
    default:
      return null;
  }
}
