import { describe, expect, test } from "bun:test";
import { PANEL_LIST_CAP } from "../constants";
import { lastIndex, navIndex, shownRows } from "./nav";

describe("the rows the panel keys move over", () => {
  test("a cursor never stands past the rows the pane draws", () => {
    const files = PANEL_LIST_CAP + 1400;

    expect(shownRows(files)).toBe(PANEL_LIST_CAP);

    expect(lastIndex(files)).toBe(PANEL_LIST_CAP - 1);

    expect(navIndex(PANEL_LIST_CAP - 2, files, "pageDown")).toBe(
      PANEL_LIST_CAP - 1,
    );
  });

  test("a short list keeps its own last row", () => {
    expect(shownRows(4)).toBe(4);

    expect(lastIndex(4)).toBe(3);

    expect(navIndex(0, 4, "up")).toBe(0);

    expect(navIndex(3, 4, "down")).toBe(3);
  });

  test("a list with no rows answers row zero, never a negative one", () => {
    expect(lastIndex(0)).toBe(0);

    expect(navIndex(0, 0, "pageDown")).toBe(0);
  });
});
