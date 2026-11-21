import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window, written } from "./rig";
import { DOCUMENT_ITEMS } from "../src/plugins/core/test/fixtures/documents";

screenTest(
  "answers written into files: markdown read back as headings and tables",
  async () => {
    const screen = await window({ items: DOCUMENT_ITEMS });
    expect(screen.words().length).toBeGreaterThan(15);
    await frame("documents", screen, WINDOW);
  },
);
