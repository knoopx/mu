import { expect } from "bun:test";
import { PATCH_ITEMS, WINDOW, frame, screenTest, window } from "./rig";

screenTest(
  "edits shown as the diff: the lines removed and the lines added",
  async () => {
    const screen = await window({ items: PATCH_ITEMS });
    expect(screen.says("src/plugins/core/lib/composer/panelHeight.ts")).toBe(
      true,
    );

    expect(screen.codeMentions("slots.hints ? hintLineBox(t) : 0")).toBe(1);
    expect(screen.codeMentions("panelBoxHeight(t)")).toBe(1);
    await frame("patches", screen, WINDOW);
  },
);
