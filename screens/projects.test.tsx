import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { PROJECT_SWITCH_ITEMS } from "../src/plugins/projects/test/fixtures/project-switch";

screenTest(
  "open another folder: every project this app has worked in",
  async () => {
    const screen = await window({
      items: PROJECT_SWITCH_ITEMS,
      mode: pickMode("projects"),
    });
    expect(screen.says("projects")).toBe(true);
    await frame("projects", screen, WINDOW);
  },
);
