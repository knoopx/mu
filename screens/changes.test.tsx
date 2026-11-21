import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { CHANGE_STACK_ITEMS } from "../src/plugins/vcs/test/fixtures/change-stack";
import { STACK_REPO } from "../test/fixtures/repo";

screenTest(
  "your changes, as a stack: the lane graph, the bookmarks, the diff",
  async () => {
    const screen = await window({
      items: CHANGE_STACK_ITEMS,
      mode: pickMode("changes"),
      repo: STACK_REPO,
    });
    expect(screen.words().length).toBeGreaterThan(40);

    expect(screen.says("main")).toBe(true);
    expect(screen.says("14 changes in Stack")).toBe(true);
    await frame("changes", screen, WINDOW);
  },
);
