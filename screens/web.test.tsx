import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { PAGE_READ_ITEMS } from "../src/plugins/web-fetch/test/fixtures/page-read";

screenTest(
  "web pages read inside the app: the page drawn as the page",
  async () => {
    const screen = await window({ items: PAGE_READ_ITEMS });

    expect(screen.paintedMentions("Structs")).toBeGreaterThan(0);
    expect(screen.codeMentions("## Structs")).toBe(0);
    expect(screen.codeMentions("# photon")).toBe(0);
    expect(screen.says("886 characters")).toBe(true);
    await frame("web", screen, WINDOW);
  },
);
