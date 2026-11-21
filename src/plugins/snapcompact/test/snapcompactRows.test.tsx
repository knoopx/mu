import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import { logScene } from "../../../../test/stage/log";
import { SNAPCOMPACT_ITEMS } from "./fixtures/snapcompact";

afterEach(releaseAll);

const NOTE = "Compacted · 2 frames archived";

describe("a span kept as pictures", () => {
  test("the note says what was archived, in figures", async () => {
    const screen = await logScene({ items: SNAPCOMPACT_ITEMS });
    const note = screen.ink(NOTE);
    expect(note.text).toContain("2 frames archived");
    expect(note.text).toContain("span of 249 925 characters");
    expect(note.text).toContain("summary replaced by the frame reader's guide");

    expect(screen.mentions("frames archived")).toBe(1);
  });

  test("the note points at pages the reader can go and check", async () => {
    const screen = await logScene({ items: SNAPCOMPACT_ITEMS });

    expect(screen.says("001.png")).toBe(true);
    expect(screen.says("002.png")).toBe(true);
    expect(screen.says("1 742 × 2 338")).toBe(true);
    expect(screen.says("412 KB")).toBe(true);
    expect(screen.says("388 KB")).toBe(true);
  });

  test("the evidence around it stays ordinary rows", async () => {
    const screen = await logScene({ items: SNAPCOMPACT_ITEMS });
    expect(screen.says("ls -l $(mu frames --session current)")).toBe(true);
    expect(screen.says("1 742 × 2 338")).toBe(true);
    expect(screen.says("mu replay --session current --explain")).toBe(true);
    expect(screen.says("request rebuilt from the session file")).toBe(true);
  });
});
