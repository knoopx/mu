import { expect } from "bun:test";
import { TALL, frame, screenTest, window } from "./rig";
import { COMMAND_LENSES_ITEMS } from "../src/plugins/lenses/test/fixtures/command-lenses";
import { answer } from "../test/fixtures/turn";

screenTest(
  "command output turned into tables: errors, a test tally, hits, a listing",
  async () => {
    const screen = await window({ items: COMMAND_LENSES_ITEMS }, TALL);

    expect(screen.says("3 errors · 2 files")).toBe(true);
    expect(screen.says("37 tests · 2 failed · 4 files · 4.21s")).toBe(true);
    expect(screen.says("3 hits · 1 file")).toBe(true);
    expect(screen.says("4 entries · 2 dirs · 27 KB")).toBe(true);
    expect(screen.says("feat(lenses): read a command's answer into rows")).toBe(
      true,
    );
    expect(screen.words().length).toBeGreaterThan(60);
    await frame("command-lenses", screen, TALL);
  },
);
