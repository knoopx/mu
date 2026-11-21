import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { SESSION_ITEMS } from "../src/plugins/core/test/fixtures/photo-strip";
import {
  SESSION_TREE_FIXTURE,
  SESSION_TREE_LEAF_ID,
} from "../test/fixtures/tree";

screenTest(
  "jump back to any point in the conversation: the tree, and where 'here' is",
  async () => {
    const screen = await window({
      items: SESSION_ITEMS,
      mode: pickMode("tree", ""),
      tree: { tree: SESSION_TREE_FIXTURE, leafId: SESSION_TREE_LEAF_ID },
    });

    expect(screen.says("here")).toBe(true);
    expect(screen.words().length).toBeGreaterThan(20);
    await frame("sessions", screen, WINDOW);
  },
);
