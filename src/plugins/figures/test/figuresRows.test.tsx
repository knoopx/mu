import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import { logScene } from "../../../../test/stage/log";
import { CHART_BAD_ITEM, CHART_ITEM } from "../../../../test/fixtures/chart";

afterEach(releaseAll);

describe("a plot, drawn", () => {
  test("its header states what the plot measured, and counts nothing it left out", async () => {
    const screen = await logScene({ items: [CHART_ITEM] });
    const header = screen.ink("bar · Apr → Dec");
    expect(header.text).toContain(
      "one change per working day, most months — the December drop is the holiday gap",
    );

    expect(screen.mentions("the December drop is the holiday gap")).toBe(1);

    expect(screen.countOf("9")).toBe(1);
    expect(screen.countOf("41 → 134")).toBe(1);

    expect(screen.says("not plotted")).toBe(false);
  });

  test("its readings stand beside the picture a model cannot see", async () => {
    const screen = await logScene({ items: [CHART_ITEM] });

    expect(screen.says("41 → 134")).toBe(true);
    expect(screen.says("Oct 134")).toBe(true);
    expect(screen.says("commits")).toBe(true);
  });

  test("the axis is one line of labels, in the order the points came", async () => {
    const screen = await logScene({ items: [CHART_ITEM] });
    const months = [
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const seen = months.map((month) => {
      const marks = screen.inkOf("").filter((entry) => entry.text === month);
      expect(marks.length).toBe(1);
      return marks[0]!;
    });

    for (const mark of seen) expect(mark.y).toBe(seen[0]!.y);
    for (let i = 1; i < seen.length; i++)
      expect(seen[i]!.x).toBeGreaterThan(seen[i - 1]!.x);
  });

  test("a value that is not a number refuses the plot and names the cell", async () => {
    const screen = await logScene({ items: [CHART_BAD_ITEM] });
    const header = screen.ink("one value is not a number");
    expect(header.text).toContain("nothing was plotted");
    expect(header.text).toContain("point 1 (“Oct”) holds 1,234");

    expect(screen.says("point 1 · Oct")).toBe(true);
    expect(screen.says("1,234 is not a number")).toBe(true);
    expect(screen.countOf("Apr")).toBe(0);
    expect(screen.says("41 → 134")).toBe(false);
  });
});
