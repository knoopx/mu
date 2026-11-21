import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { PLUGIN_LIST_ITEMS } from "../src/plugins/core/test/fixtures/plugin-list";

screenTest(
  "what this build is made of: every plugin and what it registered",
  async () => {
    const screen = await window({
      items: PLUGIN_LIST_ITEMS,
      mode: pickMode("plugins"),
    });
    expect(screen.says("plugins")).toBe(true);
    await frame("plugins", screen, WINDOW);
  },
);
