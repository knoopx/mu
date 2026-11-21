import { afterEach, describe, expect, test } from "bun:test";
import { PLAN_TOOL } from "../constants";
import { releaseAll, type Screen } from "../../../../test/harness";
import { ink, logScene, plates } from "../../../../test/stage/log";
import {
  PLAN_BAD_ITEM,
  PLAN_LATER_ITEM,
  PLAN_OPEN_ITEM,
  PLAN_OPEN_PARAMS,
} from "../../../../test/fixtures/plan";
import { running } from "../../../../test/fixtures/turn";

afterEach(releaseAll);

const laneBoxes = (screen: Awaited<ReturnType<typeof logScene>>) =>
  screen
    .every("div")
    .map((element) => {
      const b = screen.boundsOf(element);
      return {
        x: b?.x ?? Number.NaN,
        y: b?.y ?? Number.NaN,
        width: b?.width ?? Number.NaN,
        height: b?.height ?? Number.NaN,
        fill: String(element.style.backgroundColor ?? ""),
        round: element.style.borderRadius !== undefined,
      };
    })
    .filter(
      (box) =>
        Number.isFinite(box.x) &&
        box.x > 20 &&
        box.x < 90 &&
        box.height > 0 &&
        box.width > 0,
    );

const beads = (screen: Awaited<ReturnType<typeof logScene>>) =>
  laneBoxes(screen)
    .filter((box) => box.round && Math.abs(box.width - box.height) <= 1)
    .filter((box) => box.width > 9 && box.width < 26)
    .sort((left, right) => left.y - right.y);

const rails = (screen: Awaited<ReturnType<typeof logScene>>) =>
  laneBoxes(screen)
    .filter((box) => !box.round && box.width <= 3)
    .sort((left, right) => left.y - right.y);

const numbers = (
  screen: Awaited<ReturnType<typeof logScene>>,
  count: number,
) => {
  const digits = ink(screen)
    .filter((entry) => /^[1-9]$/.test(entry.text))
    .sort((left, right) => left.y - right.y);
  expect(digits.length).toBeGreaterThanOrEqual(count);
  for (const digit of digits.slice(0, count)) expect(digit.x).toBe(digits[0].x);
  return digits;
};

const steps = (screen: Screen) => [
  screen.says("write the plan contract in lib/steps.ts"),
  screen.says("draw the plan rows in the log"),
  screen.says("wire `plan` into the agent's tool list"),
];

describe("the plan an agent wrote down before it started", () => {
  test("the header counts where the plan stands and names the current step", async () => {
    const screen = await logScene({ items: [PLAN_OPEN_ITEM] });
    const header = screen.ink("0/6 · read how a plugin's tool rows are drawn");
    expect(header.text).toContain("0/6");
    expect(header.text).toContain("read how a plugin's tool rows are drawn");
  });

  test("every step is one row of the lane: its number, its words", async () => {
    const screen = await logScene({ items: [PLAN_OPEN_ITEM] });
    for (const drawn of steps(screen)) expect(drawn).toBe(true);

    expect(beads(screen)).toHaveLength(6);
    numbers(screen, 6);
  });

  test("the lane runs unbroken down the row, and through the middle of each point", async () => {
    const screen = await logScene({ items: [PLAN_OPEN_ITEM] });
    const points = beads(screen);
    const runs = rails(screen);
    expect(points.length).toBeGreaterThan(1);

    for (const [at, point] of points.entries()) {
      if (at > 0)
        expect(
          runs.some((run) => Math.abs(run.y + run.height - point.y) <= 1),
        ).toBe(true);
      if (at < points.length - 1)
        expect(
          runs.some((run) => Math.abs(run.y - (point.y + point.height)) <= 1),
        ).toBe(true);
    }

    for (const point of points) {
      const near = runs.filter(
        (run) =>
          Math.abs(run.x + run.width / 2 - (point.x + point.width / 2)) < 10,
      );
      expect(near.length).toBeGreaterThan(0);
      for (const run of near)
        expect(
          Math.abs(run.x + run.width / 2 - (point.x + point.width / 2)),
        ).toBeLessThanOrEqual(1.5);
    }
  });

  test("each number sits in the middle of the point it is drawn on", async () => {
    const screen = await logScene({ items: [PLAN_OPEN_ITEM] });
    const points = beads(screen);

    for (const [at, point] of points.entries()) {
      const digit = String(at + 1);
      const painted = screen
        .inkOf(digit)
        .filter(
          (entry) =>
            entry.text === digit &&
            entry.y > point.y - 12 &&
            entry.y < point.y + point.height + 12,
        );
      expect(painted).toHaveLength(1);
      const ink = painted[0];
      expect(
        Math.abs(ink.x + ink.width / 2 - (point.x + point.width / 2)),
      ).toBeLessThanOrEqual(1.5);
      expect(
        Math.abs(ink.y + ink.height / 2 - (point.y + point.height / 2)),
      ).toBeLessThanOrEqual(2);
    }
  });

  test("the status is drawn on the point, not spelled beside it", async () => {
    const screen = await logScene({ items: [PLAN_OPEN_ITEM] });

    expect(screen.says("in progress")).toBe(false);
    expect(screen.countOf("pending")).toBe(0);

    const points = beads(screen);
    const running = points.filter((point) => point.fill !== "transparent");
    const ahead = points.filter((point) => point.fill === "transparent");
    expect(running).toHaveLength(1);
    expect(ahead).toHaveLength(5);
  });

  test("the statuses move when the same list is sent again", async () => {
    const first = await logScene({ items: [PLAN_OPEN_ITEM] });
    const before = first.countOf("pending");
    first.unmount();

    const screen = await logScene({ items: [PLAN_LATER_ITEM] });
    expect(screen.ink("2/6 · draw the plan rows in the log").text).toContain(
      "2/6",
    );

    const points = beads(screen);
    expect(points).toHaveLength(6);
    const filled = points.filter((point) => point.fill !== "transparent");
    expect(filled).toHaveLength(3);
    expect(before).toBe(0);
    expect(screen.says("completed")).toBe(false);
  });

  test("a plan still being written paints bars in its card, and no words", async () => {
    const screen = await logScene({
      items: [running("call-plan-writing", PLAN_TOOL, PLAN_OPEN_PARAMS)],
    });

    const header = screen.ink("writing the plan");
    expect(screen.countOf("writing the plan")).toBe(1);

    expect(screen.says(PLAN_OPEN_PARAMS.steps[0].content)).toBe(false);

    const bars = plates(screen).filter(
      (plate) => plate.y >= header.y + header.height && plate.height <= 16,
    );
    expect(bars.length).toBeGreaterThanOrEqual(3);
    expect(
      ink(screen)
        .filter(
          (entry) =>
            entry.y >= header.y + header.height &&
            !/[\u2800-\u28FF]/.test(entry.text),
        )
        .map((entry) => entry.text),
    ).toEqual([]);
  });

  test("a step with a status and nothing to do is refused, and named", async () => {
    const screen = await logScene({ items: [PLAN_BAD_ITEM] });
    expect(screen.ink("step 2 names nothing to do").text).toContain("step 2");
    expect(screen.says("(nothing to do)")).toBe(true);
    expect(screen.says("no content")).toBe(true);

    expect(screen.says("0/6")).toBe(false);
    expect(beads(screen)).toHaveLength(0);
  });
});
