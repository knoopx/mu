import { afterEach, describe, expect, test } from "bun:test";
import type { JSX } from "react";
import {
  releaseAll,
  stage,
  type Ink,
  type Screen,
} from "../../../../test/harness";
import { chatWindow } from "../../../../test/stage/window";
import { pickMode } from "../../core/lib/composer/mode";
import { ComposerOptionRow } from "../../core/components/composer/rows";
import { bookmarkFigures } from "../lib/changeRows";
import { ROW_HEIGHT } from "../../core/lib/ui/tokens";

afterEach(releaseAll);

const BOX = 420;
const WINDOW = { width: BOX + 120, height: 4 * ROW_HEIGHT };

const CRAWLS =
  "refactor(lenses): a plate of text states no line counts of itself, and the plate holds";
const CUTS =
  "refactor(toolsets): toolset-list answers the whole index and says what it cost to load";

function StackScene(): JSX.Element {
  return (
    <div style={{ width: BOX, display: "flex", flexDirection: "column" }}>
      {[
        { label: CRAWLS, scrolls: true },
        { label: CUTS, scrolls: false },
      ].map((row) => (
        <ComposerOptionRow
          key={row.label}
          label={row.label}
          labelScrolls={row.scrolls}
          description="1d"
          tabular
          figures={bookmarkFigures(["main"], "#d4a72c")}
          picked={false}
          active={row.scrolls}
          onClick={() => undefined}
        />
      ))}
    </div>
  );
}

const onRow = (screen: Screen, label: string, word: string): Ink => {
  const line = screen.ink(label).y;
  const cells = screen
    .inkOf(word)
    .filter((entry) => Math.abs(entry.y - line) <= ROW_HEIGHT / 2);
  expect(cells.length).toBe(1);
  return cells[0]!;
};

describe("a change stack row whose name does not fit", () => {
  test("the travelling name is laid out whole, past the room the row has", async () => {
    const screen = await stage(<StackScene />, WINDOW);
    const cut = screen.ink(CUTS);
    const whole = screen.ink(CRAWLS);

    expect(cut.x + cut.width).toBeLessThanOrEqual(BOX);
    expect(whole.width).toBeGreaterThan(cut.width);
  });

  test("the line opens at its head, where the other rows' names open", async () => {
    const screen = await stage(<StackScene />, WINDOW);

    expect(
      Math.abs(screen.ink(CRAWLS).x - screen.ink(CUTS).x),
    ).toBeLessThanOrEqual(1);
  });

  test("the name's overflow moves nothing else on the row", async () => {
    const screen = await stage(<StackScene />, WINDOW);

    for (const word of ["main", "1d"]) {
      const crawl = onRow(screen, CRAWLS, word);
      const cut = onRow(screen, CUTS, word);
      expect(Math.abs(crawl.x - cut.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(crawl.width - cut.width)).toBeLessThanOrEqual(1);
    }
    const age = onRow(screen, CRAWLS, "1d");
    expect(age.x + age.width).toBeLessThanOrEqual(BOX);
  });
});

const NARROW = { width: 620, height: 620 };

const LEFT = "docs(readme): what the changes scenes show";
const ONTO = "fix(env): keep mu's loader paths out of the children it spawns";
const NEVER = "chore(deps): bump the adwaita-gpuix source pin to ac89bb4";
const STACK_ROWS = [LEFT, ONTO, NEVER];

describe("the change stack's own window", () => {
  test("the crawl follows the cursor: one row travels, the row it left stops", async () => {
    const screen = await chatWindow({ mode: pickMode("changes") }, NARROW);

    const before = new Map(
      STACK_ROWS.map((name) => [name, screen.ink(name).width]),
    );
    await screen.press("down");
    const grew = STACK_ROWS.filter(
      (name) => screen.ink(name).width > (before.get(name) ?? 0),
    );
    const back = STACK_ROWS.filter(
      (name) => screen.ink(name).width < (before.get(name) ?? 0),
    );
    expect(grew).toEqual([ONTO]);
    expect(back).toEqual([LEFT]);
  });
});
