import { afterEach, describe, expect, test } from "bun:test";

import { releaseAll, type Screen } from "../../../../test/harness";
import { logScene, plates, type Plate } from "../../../../test/stage/log";
import {
  EDIT_FIGURE,
  MARKDOWN_EDIT_ITEM,
  MARKDOWN_WRITE_ITEM,
  WRITE_FIGURE,
} from "./fixtures/markdown-page";

afterEach(releaseAll);

const cards = (screen: Screen): Plate[] =>
  plates(screen).filter((plate) => plate.width > 400);

describe("a move on the buffer", () => {
  test("a write states its measures on the line, and draws no card under it", async () => {
    const screen = await logScene({ items: [MARKDOWN_WRITE_ITEM] });

    expect(screen.says(`${String(WRITE_FIGURE.lines)} lines`)).toBe(true);
    expect(screen.says(`${String(WRITE_FIGURE.words)} words`)).toBe(true);

    expect(cards(screen)).toHaveLength(0);
  });

  test("an edit puts its counts on the line, and one row per change under it", async () => {
    const screen = await logScene({ items: [MARKDOWN_EDIT_ITEM] });

    const applied = String(EDIT_FIGURE.applied);
    const total = String(EDIT_FIGURE.applied + EDIT_FIGURE.refused);
    expect(screen.says(`${applied} of ${total} changes`)).toBe(true);

    expect(screen.says("refused")).toBe(true);
    // The refused change stands in three lines of the document, and the row says
    // that count: it is the reason the change did not land.
    expect(screen.says("3 places")).toBe(true);

    expect(cards(screen)).toHaveLength(1);
  });
});
