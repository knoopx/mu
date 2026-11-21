import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { TYPESCRIPT_ITEMS } from "../src/plugins/typescript/test/fixtures/checked-write";

screenTest(
  "a write the checker read back: the finding stands under the patch it describes",
  async () => {
    const screen = await window({ items: TYPESCRIPT_ITEMS });
    expect(screen.says("CHART_PAD")).toBe(true);
    await frame("typescript", screen, WINDOW);
  },
);
