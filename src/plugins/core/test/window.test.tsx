import { afterEach, describe, expect, test } from "bun:test";
import { plateOf, releaseAll, type Screen } from "../../../../test/harness";
import { chatWindow } from "../../../../test/stage/window";
import {
  STAGE_BOOKMARK,
  STAGE_PROJECT_PATH,
} from "../../../../test/fixtures/stage";
import { SESSION_ITEMS, STREAM_TURN } from "./fixtures/photo-strip";
import { answer, usage, userTurn } from "../../../../test/fixtures/turn";
import { JUMP_TO_LATEST } from "../components/JumpToLatest";
import { PAGE_INSET } from "../lib/ui/transcriptLayout";
import { CONTEXT_RING_WIDTH } from "../components/composer/pills";
import { plates } from "../../../../test/stage/log";
import type { TranscriptItem } from "../lib/agent/transcriptState";
import type { ElementBounds } from "@gpuix/native";
import type { TestElement } from "@gpuix/native/testing";

afterEach(releaseAll);

const BRAILLE = /[\u2800-\u28FF]/;

const settled: TranscriptItem[] = SESSION_ITEMS;
const inFlight: TranscriptItem[] = [...SESSION_ITEMS, ...STREAM_TURN];

const laidOut = (screen: Screen) =>
  screen
    .inkOf("")
    .filter((entry) => Number.isFinite(entry.x) && Number.isFinite(entry.y));

const thisFolder = STAGE_PROJECT_PATH;

const thisBookmark = STAGE_BOOKMARK;

const LONG_LOG: TranscriptItem[] = Array.from({ length: 40 }, (_unused, at) =>
  userTurn(`u-tail-${String(at)}`, `turn ${String(at)} of a long log`, at),
);

// A log whose last row runs longer than the page, the shape a long answer makes.
const TALL_LAST: TranscriptItem[] = [
  ...Array.from({ length: 8 }, (_unused, at) =>
    userTurn(`u-tall-${String(at)}`, `turn ${String(at)} of a long log`, at),
  ),
  answer(
    "a-tall-last",
    Array.from({ length: 200 }, (_unused, at) => `line ${String(at)}`).join(
      "\n",
    ),
  ),
];

const wheelOverLog = async (screen: Screen, dy: number): Promise<void> => {
  await screen.app.mouse.wheel({ x: 640, y: 400 }, 0, dy);
  await screen.frame();
};

const draftPlate = (screen: Screen) => {
  const below = plates(screen).filter((plate) => plate.y > 700);
  if (below.length === 0) throw new Error("no draft plate on the page");
  return below.reduce((a, b) => (b.width > a.width ? b : a));
};

const boxOf = (
  screen: Screen,
  element: TestElement | null | undefined,
): ElementBounds => {
  const box =
    element === null || element === undefined ? null : screen.boundsOf(element);
  if (box === null) throw new Error("the claim needs an element the page drew");
  return box;
};

// A reader's wheel travels in flicks, and the log says what it can see on the
// flick after the one that moved it.
const scrollUpByHand = async (screen: Screen): Promise<void> => {
  await screen.app.mouse.wheel({ x: 640, y: 400 }, 0, 400);
  await screen.app.mouse.wheel({ x: 640, y: 400 }, 0, 300);
  await screen.frame();
};

describe("the window", () => {
  test("it names the folder it is a window on, and the bookmark it stands on", async () => {
    const screen = await chatWindow({ items: settled });
    const ink = laidOut(screen);
    const found = ink.find((entry) => entry.text === thisFolder);
    if (found === undefined) throw new Error(`no header row for ${thisFolder}`);
    const folder = found;

    expect(folder.x).toBe(PAGE_INSET);

    const bookmark = ink.find(
      (entry) =>
        entry.y === folder.y &&
        entry.x > folder.x + folder.width &&
        entry.text === thisBookmark,
    );
    if (bookmark === undefined)
      throw new Error(`no bookmark ${thisBookmark} beside ${thisFolder}`);
  });

  test("the session's own figures are kept in one line at the bottom", async () => {
    const screen = await chatWindow({ items: settled });
    const ink = laidOut(screen);
    const bottom = Math.max(...ink.map((entry) => entry.y));
    const bar = ink.filter((entry) => Math.abs(entry.y - bottom) <= 4);
    const line = bar.map((entry) => entry.text).join(" ");

    expect(line).toMatch(/\d+ turns/);
    expect(line).toMatch(/↑[\d.]+K ↓[\d.]+K/);
    expect(line).toMatch(/\d+m \d+s/);
    expect(line).toMatch(/[\d.]+ tok\/s/);
    for (const entry of bar)
      expect(entry.x + entry.width).toBeLessThanOrEqual(1280);
  });

  test("a session in flight is marked in the composer's band, not written as prose", async () => {
    const screen = await chatWindow({ items: inFlight, streaming: true });

    expect(screen.says("Working")).toBe(false);
    expect(screen.says("Loading")).toBe(false);

    const ink = laidOut(screen);
    const bar = Math.max(...ink.map((entry) => entry.y));
    const marks = ink.filter((entry) => BRAILLE.test(entry.text));
    expect(marks.length).toBe(1);

    expect(marks[0]!.y).toBeLessThan(bar);
    expect(marks[0]!.y).toBeGreaterThan(bar - 120);
    expect(marks[0]!.x).toBeLessThan(PAGE_INSET);
  });

  test("a settled window hangs no mark beside the composer", async () => {
    const screen = await chatWindow({ items: settled, streaming: false });
    expect(
      laidOut(screen).filter((entry) => BRAILLE.test(entry.text)).length,
    ).toBe(0);
  });

  test("the draft is the window's, and it is on the page before it is sent", async () => {
    const screen = await chatWindow({
      items: settled,
      draft: "crop the portrait out of the sheet",
    });
    expect(screen.painted()).toContain("crop the portrait out of the sheet");

    const ink = laidOut(screen);
    const bottom = Math.max(...ink.map((entry) => entry.y));
    const line = ink
      .filter((entry) => Math.abs(entry.y - bottom) <= 4)
      .map((entry) => entry.text)
      .join(" ");
    expect(line).toMatch(/\d+ turns/);
  });

  test("a conversation longer than the page is still shown at its newest row", async () => {
    const screen = await chatWindow({ items: settled });
    expect(
      screen.paintedMentions("a portrait costs one scroll"),
    ).toBeGreaterThan(0);
  });

  test("the page opens as far from the top edge as the draft stands from the bottom", async () => {
    const air: TranscriptItem[] = [
      userTurn("u-page-air", "what does this folder hold?", 0),
    ];
    const screen = await chatWindow({ items: air });

    const all = plates(screen);
    const below = all.filter((plate) => plate.y > 700);
    const sheet =
      below.length === 0
        ? undefined
        : below.reduce((a, b) => (b.width > a.width ? b : a));
    const card = all.find((plate) => plate.y < 100);
    if (sheet === undefined || card === undefined)
      throw new Error(
        `no draft plate / no card among ${all.map((p) => `${p.x},${p.y} ${p.width}x${p.height}`).join(" | ")}`,
      );

    expect(card.y).toBe(40);

    expect(800 - (sheet.y + sheet.height) - CONTEXT_RING_WIDTH).toBe(card.y);
  });

  test("the way back to the end is not drawn while the log stands at its end", async () => {
    const screen = await chatWindow({ items: LONG_LOG });
    expect(screen.says(JUMP_TO_LATEST)).toBe(false);
  });

  test("a scroll the reader made by hand hangs the jump over the composer", async () => {
    const screen = await chatWindow({ items: LONG_LOG });
    const resting = draftPlate(screen);
    await scrollUpByHand(screen);

    expect(screen.says(JUMP_TO_LATEST)).toBe(true);
    expect(screen.paintedMentions("turn 39")).toBe(0);

    const chip = boxOf(screen, plateOf(screen, screen.ink(JUMP_TO_LATEST)));
    const draft = draftPlate(screen);

    // It hangs in the middle of the page's width, over the composer.
    expect(Math.round(chip.x + chip.width / 2)).toBe(640);
    expect(chip.y + chip.height).toBeLessThanOrEqual(draft.y);
    expect(draft.y - (chip.y + chip.height)).toBeLessThanOrEqual(40);

    // The way down is a glyph standing before the words.
    const glyph = boxOf(screen, screen.every("img")[0]);
    expect(glyph.x).toBeLessThan(screen.ink(JUMP_TO_LATEST).x);
    expect(glyph.y).toBeGreaterThanOrEqual(chip.y);
    expect(glyph.y + glyph.height).toBeLessThanOrEqual(chip.y + chip.height);

    // It floats: the composer never moved down to make room for it.
    expect(draft.y).toBe(resting.y);
  });

  test("the jump puts the log back at its end and takes itself away", async () => {
    const screen = await chatWindow({ items: LONG_LOG });
    await scrollUpByHand(screen);
    expect(screen.says(JUMP_TO_LATEST)).toBe(true);

    await screen.clickOn(JUMP_TO_LATEST);

    expect(screen.says(JUMP_TO_LATEST)).toBe(false);
    expect(screen.paintedMentions("turn 39")).toBeGreaterThan(0);
  });

  test("a hand scroll back onto the end takes the jump away", async () => {
    const screen = await chatWindow({ items: LONG_LOG });
    await scrollUpByHand(screen);
    expect(screen.says(JUMP_TO_LATEST)).toBe(true);

    // gpui says nothing once a scroll runs out at the end, so the last flick
    // down is answered by where the log stands, not by the range it last sent.
    await wheelOverLog(screen, -400);
    await wheelOverLog(screen, -400);
    await wheelOverLog(screen, -400);

    expect(screen.says(JUMP_TO_LATEST)).toBe(false);
    expect(screen.paintedMentions("turn 39")).toBeGreaterThan(0);
  });

  test("a last row taller than the page hangs the jump once the reader scrolls", async () => {
    const screen = await chatWindow({ items: TALL_LAST });
    expect(screen.says(JUMP_TO_LATEST)).toBe(false);

    await wheelOverLog(screen, 400);

    expect(screen.says(JUMP_TO_LATEST)).toBe(true);

    await wheelOverLog(screen, -1200);
    await wheelOverLog(screen, -400);

    expect(screen.says(JUMP_TO_LATEST)).toBe(false);
  });

  test("a conversation shorter than the page opens at its top, not at its bottom", async () => {
    const short: TranscriptItem[] = [
      userTurn("u-short-page", "what does this folder hold?", 0),
      {
        ...answer(
          "a-short-page",
          "A workspace, a README, and one source file.",
        ),
        usage: usage(820, 44, 0, 0, 1),
      },
    ];
    const screen = await chatWindow({ items: short });
    const question = screen.ink("what does this folder hold?");

    const turn = Math.min(...screen.inkOf("0.7 tok/s").map((entry) => entry.y));

    expect(question.y).toBeLessThan(120);
    expect(turn).toBeGreaterThan(question.y);
    expect(turn).toBeLessThan(400);
  });
});
