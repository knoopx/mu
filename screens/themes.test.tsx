import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { THEME_ITEMS } from "../src/plugins/core/test/fixtures/looks-rules";
import { ACCENT_ITEMS } from "../src/plugins/core/test/fixtures/looks-accent";

screenTest(
  "dark and light: a scheme picked, the whole window re-drawn",
  async () => {
    const screen = await window(
      { items: THEME_ITEMS, mode: pickMode("theme") },
      { scheme: "nightsky" },
    );
    expect(screen.says("Nightsky")).toBe(true);
    await frame("themes", screen, WINDOW);
  },
);

screenTest(
  "accent colour: the list over a window painted with the accent",
  async () => {
    const screen = await window(
      { items: ACCENT_ITEMS, mode: pickMode("accent") },
      { scheme: "light", accent: "orange" },
    );
    expect(screen.says("Scheme default")).toBe(true);
    await frame("accents", screen, WINDOW);
  },
);
