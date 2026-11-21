import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { join } from "node:path";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { AGENT_JOB_ITEMS } from "../src/plugins/core/test/fixtures/agent-jobs";
import {
  holdMemoryRows,
  MEMORY_SHOWCASE_RECORDS,
} from "../test/fixtures/memories";

screenTest(
  "what the project remembers: its records, and how many nobody has confirmed",
  async () => {
    holdMemoryRows(MEMORY_SHOWCASE_RECORDS);
    const screen = await window({
      items: AGENT_JOB_ITEMS,
      mode: pickMode("memories", ""),
    });
    const band = screen.words().join(" ");

    expect(band).toContain("memories in the store");
    expect(band).toContain("this project's");
    await frame("memories", screen, WINDOW);
  },
);
