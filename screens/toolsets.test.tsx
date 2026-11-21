import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { TOOLSET_LIST_ITEM } from "../test/fixtures/toolsets";

screenTest(
  "the tools this build has, by group, with what each group is for",
  async () => {
    const screen = await window({ items: [TOOLSET_LIST_ITEM] });
    expect(screen.says("15 toolsets")).toBe(true);
    await frame("toolsets", screen, WINDOW);
  },
);
