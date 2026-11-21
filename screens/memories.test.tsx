import { expect, vi } from "vitest";
import { WINDOW, frame, screenTest, window } from "./rig";
import { join } from "node:path";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { AGENT_JOB_ITEMS } from "../src/plugins/core/test/fixtures/agent-jobs";
import {
  holdMemoryRows,
  MEMORY_SHOWCASE_RECORDS,
} from "../test/fixtures/memories";

// The panel reads the store singleton, so this frame hands it the records it
// draws: the picture is the same on every machine that shoots it.
vi.mock("../src/plugins/memory/lib/store", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/plugins/memory/lib/store")>();
  const { memoryStub } = await import("../test/fixtures/memories");
  return { ...real, memoryStore: memoryStub };
});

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
