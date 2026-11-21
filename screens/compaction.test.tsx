import { expect } from "bun:test";
import { WINDOW, frame, frames, screenTest, window } from "./rig";
import { SNAPCOMPACT_ITEMS } from "../src/plugins/snapcompact/test/fixtures/snapcompact";

screenTest(
  "old work is not thrown away: a compacted span kept as pictures",
  async () => {
    const screen = await window({ items: SNAPCOMPACT_ITEMS });
    expect(screen.says("frames archived")).toBe(true);
    await frame("compaction", screen, WINDOW);
  },
);
