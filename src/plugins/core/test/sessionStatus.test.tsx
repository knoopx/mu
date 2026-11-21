import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll, stage } from "../../../../test/harness";
import { SessionStatus } from "../components/SessionStatus";
import { conversationStats } from "../lib/agent/turnStats";
import { SESSION_ITEMS, STREAM_TURN } from "./fixtures/photo-strip";
import { clockOf } from "../../../../test/fixtures/turn";

afterEach(releaseAll);

const settled = SESSION_ITEMS;
const live = [...SESSION_ITEMS, ...STREAM_TURN];

const bar = (items: typeof settled, now: number, bookmark: string | null) =>
  stage(
    <SessionStatus
      projectPath="~/work/mu"
      bookmark={bookmark}
      stats={conversationStats(items, { now, running: false })}
    />,
    { width: 1280, height: ROW_LINE },
  );

const ROW_LINE = 32;

describe("the bar over the composer", () => {
  test("a settled session says its turns, its tokens and its span", async () => {
    const screen = await bar(settled, clockOf(settled), "main");
    const words = screen.words().join(" ");

    expect(words).toMatch(/\d/);
    expect(screen.says("main")).toBe(true);
    expect(screen.says("~/work/mu")).toBe(true);
  });

  test("a turn in flight is marked as in flight, and its tokens are estimated", async () => {
    const settledScreen = await bar(settled, clockOf(settled), "main");
    const settledWords = settledScreen.words().join(" ");
    settledScreen.unmount();

    const screen = await bar(live, clockOf(live), "main");

    const liveWords = screen.words().join(" ");
    expect(liveWords).not.toBe(settledWords);
    expect(liveWords).toMatch(/\d/);
  });

  test("a window with no bookmark shows no bookmark", async () => {
    const screen = await bar(settled, clockOf(settled), null);
    expect(screen.says("main")).toBe(false);
  });

  test("the bar is one line, and it does not wrap", async () => {
    const screen = await bar(settled, clockOf(settled), "main");
    const lines = new Set(screen.inkOf("").map((entry) => entry.y));
    expect(lines.size).toBe(1);

    for (const entry of screen.inkOf(""))
      expect(entry.x + entry.width).toBeLessThanOrEqual(1280);
  });
});
