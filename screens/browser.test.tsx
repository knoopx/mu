import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { HISTORY_ITEM, TABS_ITEM } from "../test/fixtures/browser";

screenTest(
  "the tabs of the browser that is open, and what was visited in it",
  async () => {
    const screen = await window({ items: [TABS_ITEM, HISTORY_ITEM] });
    expect(screen.says("adwaita-gpuix")).toBe(true);
    expect(screen.says("Radio 4 — live")).toBe(true);
    expect(screen.says("7 tabs")).toBe(true);
    await frame("browser", screen, WINDOW);
  },
);
