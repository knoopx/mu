import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { CODEMODE_ITEMS } from "../src/plugins/core/test/fixtures/codemode-run";

screenTest(
  "live counters while it works: tokens, speed and elapsed time",
  async () => {
    const screen = await window({ items: CODEMODE_ITEMS, streaming: true });

    expect(screen.says("tok/s")).toBe(true);
    await frame("figures", screen, WINDOW);
  },
);
