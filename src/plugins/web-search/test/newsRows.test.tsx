import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import { ink, logScene } from "../../../../test/stage/log";
import { NEWS_ITEM, QUIET_NEWS_ITEM } from "./news";

afterEach(releaseAll);

const AGED = /\d+[mhd] ago$/;

describe("a news search, answered", () => {
  test("its header names the subject and the headlines it drew, and no other figure", async () => {
    const screen = await logScene({ items: [NEWS_ITEM] });
    const header = screen.ink("apple · 4 headlines");

    expect(header.text).toContain("4 headlines");

    expect(screen.says("not shown")).toBe(false);
  });

  test("every headline is one row: its rank, its title, and the outlet that wrote it", async () => {
    const screen = await logScene({ items: [NEWS_ITEM] });

    expect(
      screen.says(
        "Apple's iPhone shipments rise for a second quarter - Reuters",
      ),
    ).toBe(true);
    expect(screen.says("Reuters ·")).toBe(true);

    const ranks = ink(screen)
      .filter((entry) => /^0\d$/.test(entry.text))
      .map((entry) => entry.x);
    expect(ranks).toHaveLength(4);
    for (const x of ranks) expect(x).toBe(ranks[0]);
  });

  test("the age is the item's own, and an item the feed did not date says no age", async () => {
    const screen = await logScene({ items: [NEWS_ITEM] });

    const aged = ink(screen).filter((entry) => AGED.test(entry.text));
    expect(aged).toHaveLength(3);
  });

  test("a window with nothing written in it says which window, and draws no plate", async () => {
    const screen = await logScene({ items: [QUIET_NEWS_ITEM] });
    const header = screen.ink(
      "a company nobody wrote about · nothing written in the last 7d",
    );

    expect(header.text).toContain("nothing written in the last 7d");

    expect(screen.says("01")).toBe(false);
  });
});
