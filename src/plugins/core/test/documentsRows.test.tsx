import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import { logScene } from "../../../../test/stage/log";
import { DOCUMENT_ITEMS } from "./fixtures/documents";

afterEach(releaseAll);

describe("the log read as a document", () => {
  test("a written file names the file, and counts nothing of its own text", async () => {
    const screen = await logScene({ items: DOCUMENT_ITEMS });

    const header = screen.ink("docs/panels.md");
    expect(header.text).toBe("docs/panels.md");
    expect(screen.paintedMentions("What a panel owns")).toBeGreaterThan(0);
  });

  test("a written table is drawn as a table, not as a paragraph of pipes", async () => {
    const screen = await logScene({ items: DOCUMENT_ITEMS });

    expect(screen.codeMentions("one row per command")).toBe(1);
    expect(screen.codeMentions("6 rows + hints")).toBe(1);
    expect(screen.codeMentions("| panel | what it costs the height |")).toBe(0);
    expect(screen.codeMentions("| --- | --- |")).toBe(0);
    expect(screen.codeMentions("## What a panel owns")).toBe(0);

    expect(
      screen.codeMentions(
        "A panel is a band above the composer with one column of ink.",
      ),
    ).toBe(1);
    expect(screen.codeMentions("one measure from the top and bottom")).toBe(1);
  });

  test("a turn that was cut short stays where it stopped", async () => {
    const screen = await logScene({ items: DOCUMENT_ITEMS });

    expect(screen.says("st—")).toBe(true);
    expect(screen.says("and every column a figure can stand in")).toBe(false);
  });

  test("the whole document stands in one column", async () => {
    const screen = await logScene({ items: DOCUMENT_ITEMS });
    const left = Math.min(...screen.inkOf("").map((entry) => entry.x));
    expect(left).toBeGreaterThanOrEqual(56);
  });
});
