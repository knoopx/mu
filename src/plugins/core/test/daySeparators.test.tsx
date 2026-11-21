import { afterEach, describe, expect, test } from "bun:test";

import type { TranscriptItem } from "../lib/agent/transcriptState";
import { PAGE_INSET } from "../lib/ui/transcriptLayout";
import { inkColorOf, releaseAll, type Screen } from "../../../../test/harness";
import { answer } from "../../../../test/fixtures/turn";
import { chatWindow } from "../../../../test/stage/window";

const at = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): number => new Date(year, month - 1, day, hour, minute, 0, 0).getTime();

const MON_21 = at(2026, 11, 16, 21);
const MON_22 = at(2026, 11, 16, 22, 30);
const TUE_09 = at(2026, 11, 17, 9);
const TUE_10 = at(2026, 11, 17, 10);
const NOW = at(2026, 11, 17, 11);

const MON_ASK = "what stands in the board folder";
const MON_ANSWER =
  "Three panes: the database, the plan lane, the process strip.";
const TUE_ASK = "put a map beside them";
const TUE_ANSWER = "The map pane is open, with the places in a column.";

const overNight = (): TranscriptItem[] => [
  { kind: "user", id: "u-mon", text: MON_ASK, ts: MON_21 },
  answer("a-mon", MON_ANSWER, { startTs: MON_22 }),
  { kind: "user", id: "u-tue", text: TUE_ASK, ts: TUE_09 },
  answer("a-tue", TUE_ANSWER, { startTs: TUE_10 }),
];

const WINDOW = { width: 1280, height: 800 };

const draw = async (items: TranscriptItem[]): Promise<Screen> => {
  const screen = await chatWindow({ items, now: NOW }, WINDOW);
  await screen.frame();
  await screen.frame();
  return screen;
};

afterEach(() => {
  releaseAll();
});

const INK_LEFT = PAGE_INSET;
const INK_RIGHT = WINDOW.width - PAGE_INSET;

const seamLines = (
  screen: Screen,
): {
  y: number;
  left: { x: number; width: number };
  right: { x: number; width: number };
}[] => {
  const rules = screen
    .every("div")
    .map((element) => screen.boundsOf(element))
    .filter(
      (box) =>
        box !== null &&
        box.height <= 2 &&
        box.width >= 200 &&
        box.x >= INK_LEFT - 4 &&
        box.x + box.width <= INK_RIGHT + 4 &&
        box.y > 40 &&
        box.y < WINDOW.height - 100,
    ) as { x: number; y: number; width: number; height: number }[];

  const byLine = new Map<number, { x: number; width: number }[]>();
  for (const rule of rules) {
    const y = Math.round(rule.y);
    byLine.set(y, [...(byLine.get(y) ?? []), { x: rule.x, width: rule.width }]);
  }

  const lines: {
    y: number;
    left: { x: number; width: number };
    right: { x: number; width: number };
  }[] = [];
  for (const [y, row] of byLine) {
    const left = row.find((rule) => Math.abs(rule.x - INK_LEFT) <= 4);
    const right = row.find(
      (rule) => Math.abs(rule.x + rule.width - INK_RIGHT) <= 4,
    );
    if (left !== undefined && right !== undefined && left !== right)
      lines.push({ y, left, right });
  }
  return lines;
};

describe("a conversation over a night", () => {
  test("the night is named, once, by the day the row under it stands on", async () => {
    const screen = await draw(overNight());

    expect(screen.countOf("Today")).toBe(1);
    expect(screen.says("Yesterday")).toBe(false);
  });

  test("a session picked up the day before is named as yesterday", async () => {
    const days = [
      ...overNight(),
      {
        kind: "user",
        id: "u-wed",
        text: "and the symbols pane?",
        ts: at(2026, 11, 18, 9),
      },
      answer("a-wed", "It has no pane; the panel answers it.", {
        startTs: at(2026, 11, 18, 9, 5),
      }),
    ] as TranscriptItem[];

    const screen = await chatWindow(
      { items: days, now: at(2026, 11, 18, 11) },
      WINDOW,
    );
    await screen.frame();
    await screen.frame();

    expect(screen.countOf("Yesterday")).toBe(1);
    expect(screen.countOf("Today")).toBe(1);
  });

  test("the seam stands above the row that began the day", async () => {
    const screen = await draw(overNight());

    const seam = screen.ink("Today");
    const lastNightRow = screen.ink(MON_ASK);
    const firstLightRow = screen.ink(TUE_ASK);

    expect(seam.y).toBeGreaterThan(lastNightRow.y);
    expect(seam.y).toBeLessThan(firstLightRow.y);
  });

  test("the words stand in the middle of the page, with a rule to each edge", async () => {
    const screen = await draw(overNight());
    const seam = screen.ink("Today");

    const centre = seam.x + seam.width / 2;
    expect(Math.abs(centre - WINDOW.width / 2)).toBeLessThanOrEqual(40);

    const lines = seamLines(screen);
    expect(lines).toHaveLength(1);

    const seamLine = lines[0]!;
    expect(
      Math.abs(seamLine.y - (seam.y + seam.height / 2)),
    ).toBeLessThanOrEqual(4);
    expect(seamLine.left.x).toBeCloseTo(INK_LEFT, 0);
    expect(seamLine.right.x + seamLine.right.width).toBeCloseTo(INK_RIGHT, 0);
    expect(seamLine.left.x + seamLine.left.width).toBeLessThanOrEqual(
      seam.x + 4,
    );
    expect(seamLine.right.x).toBeGreaterThanOrEqual(seam.x + seam.width - 4);
  });

  test("the seam is quieter than the prose under it", async () => {
    const screen = await draw(overNight());

    const seam = inkColorOf(screen, screen.ink("Today"));
    const prose = inkColorOf(screen, screen.ink(MON_ASK));

    expect(seam).not.toBe(prose);
  });

  test("a day that never ended draws no seam", async () => {
    const oneDay = [
      { kind: "user", id: "u-1", text: MON_ASK, ts: TUE_09 },
      answer("a-1", MON_ANSWER, { startTs: TUE_10 }),
    ] as TranscriptItem[];

    const screen = await draw(oneDay);

    expect(screen.says("Today")).toBe(false);
    expect(screen.says("Yesterday")).toBe(false);

    expect(seamLines(screen)).toHaveLength(0);
  });
});
