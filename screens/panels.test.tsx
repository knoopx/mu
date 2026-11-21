import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { join } from "node:path";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { AGENT_JOB_ITEMS } from "../src/plugins/core/test/fixtures/agent-jobs";

screenTest(
  "panels over the input box: the file list, its keys, its preview",
  async () => {
    const screen = await window({
      items: AGENT_JOB_ITEMS,
      mode: pickMode("file"),
    });

    // The cursor walks to README.md, the one file this folder holds for real
    // as well as in the fixture: the preview beside the list then reads a
    // file that is there whichever way the run reached the disk.
    for (let at = 0; at < 5; at++) {
      await screen.press("down");
      await screen.frame();
    }

    const band = screen.words().join(" ");
    expect(band).toContain("Delete file");
    expect(band).toMatch(/\d+ files/);
    expect(screen.says("mu is a desktop app for agentic work")).toBe(true);
    expect(screen.says("the file cannot be read")).toBe(false);
    await frame("panels", screen, WINDOW);
  },
);
