import { afterEach, describe, expect, test } from "bun:test";

import { releaseAll, type Screen } from "../../../../test/harness";
import { logScene } from "../../../../test/stage/log";
import {
  DEPENDENCIES_BARE_ITEM,
  DEPENDENCIES_ITEM,
} from "../../../../test/fixtures/symbols";

afterEach(releaseAll);

// A dependency answer used to open with a drawn graph. The row itself still
// carries marks and a badge, which the log paints as small images: the picture
// is the one wider than the row it stands on.
const drawingsOf = (screen: Screen): number =>
  screen
    .every("img")
    .map((element) => screen.boundsOf(element))
    .filter((box) => box !== null && box.width > 300).length;

describe("a dependency answer with edges", () => {
  test("the header carries the fan the answer counted", async () => {
    const screen = await logScene({ items: [DEPENDENCIES_ITEM] });

    expect(screen.says("2 in · 2 out")).toBe(true);
    expect(screen.ink("src/plugins/figures/lib/plot.ts")).not.toBeNull();
  });

  test("the rows name the files, and say which link only carries types", async () => {
    const screen = await logScene({ items: [DEPENDENCIES_ITEM] });

    expect(
      screen.ink("src/plugins/figures/tools/chartRender.ts"),
    ).not.toBeNull();
    expect(
      screen.ink("src/plugins/figures/components/ChartToolRows.tsx"),
    ).not.toBeNull();

    expect(screen.ink("src/plugins/figures/types.ts")).not.toBeNull();
    expect(screen.says("reached by")).toBe(true);
    expect(screen.says("reaches")).toBe(true);
  });

  test("the answer draws no picture: the rows are the whole answer", async () => {
    const screen = await logScene({ items: [DEPENDENCIES_ITEM] });

    expect(drawingsOf(screen)).toBe(0);
    expect(screen.says("drawn as a diagram")).toBe(false);
  });
});

describe("a dependency answer with no edges", () => {
  test("the answer says the file reaches nothing", async () => {
    const screen = await logScene({ items: [DEPENDENCIES_BARE_ITEM] });

    expect(screen.says("no imports either way")).toBe(true);
    expect(drawingsOf(screen)).toBe(0);
  });
});
