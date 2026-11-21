import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { join } from "node:path";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { SYMBOL_JUMP_ITEMS } from "../src/plugins/symbols/test/fixtures/symbol-jump";

screenTest(
  "find a definition and everywhere it is used: the symbol list",
  async () => {
    const screen = await window({
      items: SYMBOL_JUMP_ITEMS,
      mode: pickMode("symbols", "composer"),
    });
    const band = screen.painted().join(" ");

    // The panel ranks every definition the staged project holds, so the list
    // is full of rows and each one says how many files reach it.
    expect(screen.says("pickComposerRow")).toBe(true);
    expect(screen.says("useChatComposer")).toBe(true);
    expect(screen.says("composerRowLabel")).toBe(true);
    expect(band).toMatch(/\b(1[0-9]|2[0-9]) of \1 match/);
    await frame("symbols", screen, WINDOW);
  },
  40_000,
);
