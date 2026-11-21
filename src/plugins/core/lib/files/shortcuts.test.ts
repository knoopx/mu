import { describe, expect, test } from "bun:test";
import {
  filePanelTakesKey,
  FILE_PANEL_HINTS,
  FILE_PANEL_SHORTCUTS,
  type KeyMods,
} from "./shortcuts";

describe("the file panel's key", () => {
  test("ctrl+/ is the panel's, and opens the filter picker", () => {
    expect(filePanelTakesKey("/", { ctrl: true })).toBe(true);
    expect(filePanelTakesKey("/", { ctrl: true, shift: true })).toBe(true);
  });

  test("a bare slash belongs to the draft, so a path can be typed", () => {
    expect(filePanelTakesKey("/", {})).toBe(false);
    expect(filePanelTakesKey(".", {})).toBe(false);
    expect(filePanelTakesKey("p", { shift: true })).toBe(false);
  });

  test("a chord the panel does not name belongs to a wider scope", () => {
    const wider: [string, KeyMods][] = [
      ["o", { ctrl: true }],
      ["e", { ctrl: true }],
      ["p", { ctrl: true }],
      ["enter", {}],
      ["escape", {}],
    ];
    for (const [key, mods] of wider)
      expect(filePanelTakesKey(key, mods)).toBe(false);
  });

  test("the hint line prints the key the panel takes, with its chord", () => {
    const hints = FILE_PANEL_HINTS.map((shortcut) => ({
      id: shortcut.id,
      desc: shortcut.desc,
      kbds: shortcut.kbds,
    }));
    expect(hints).toEqual([
      { id: "filter", desc: "filter", kbds: [["ctrl", "/"]] },
    ]);

    expect(FILE_PANEL_SHORTCUTS.length).toBe(FILE_PANEL_HINTS.length);
  });
});
