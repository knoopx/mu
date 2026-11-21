import { describe, expect, test } from "bun:test";

import { APP_KEYBINDINGS, altBoundChords } from "./definitions";
import { getKeybindings } from "./manager";
import type { KeyEvent } from "../keys";

const key = (name: string, over: Partial<KeyEvent> = {}): KeyEvent => ({
  key: name,
  keyChar: "",
  ...over,
});

describe("the keymap", () => {
  const keys = getKeybindings();

  test("no two chords answer the same keystroke", () => {
    expect(keys.conflicts()).toEqual([]);
  });

  test("Enter sends and Ctrl+Enter queues, one chord apart", () => {
    expect(keys.matches(key("enter"), "editor.submit")).toBe(true);
    expect(keys.matches(key("enter"), "composer.followUp")).toBe(false);
    expect(
      keys.matches(key("enter", { ctrl: true }), "composer.followUp"),
    ).toBe(true);
    expect(
      keys.matches(key("enter", { shift: true }), "composer.followUp"),
    ).toBe(false);
  });

  test("a chord reads as key caps beside its words, not as its own name", () => {
    expect(keys.chord("composer.memories")).toEqual(["ctrl", "shift", "u"]);

    expect(keys.chord("composer.thinking")).toEqual(["ctrl", "t"]);
  });

  test("no chord in the table names Alt", () => {
    expect(altBoundChords(APP_KEYBINDINGS)).toEqual([]);
  });

  test("no chord opens a named board", () => {
    // A view stands because a call put its answer in the log, never because a
    // keystroke asked for one. The chords that once opened the named views are
    // off the table altogether, under any id, so no later binding reclaims one.
    const bound = new Set(
      Object.values(APP_KEYBINDINGS)
        .flatMap((entries) => entries.map((entry) => entry.key))
        .map((chord) => chord.toLowerCase()),
    );
    for (const chord of [
      "ctrl+shift+m", // was board.plan
      "ctrl+shift+d", // was board.duckdb
      "ctrl+shift+c", // was board.calendar
      "ctrl+shift+r", // was board.processes
      "ctrl+shift+f", // was board.map
      "ctrl+shift+y", // was board.agenda
      "ctrl+shift+i", // was board.gallery
      "ctrl+shift+e", // was board.markdown
      "ctrl+shift+h", // was board.mermaid
      "ctrl+shift+l", // was board.kanban
      "ctrl+shift+q", // was board.markets
    ])
      expect(bound.has(chord)).toBe(false);

    expect(
      keys.matches(key("d", { ctrl: true, shift: true }), "ui.debug"),
    ).toBe(false);
    expect(
      keys.matches(key("x", { ctrl: true, shift: true }), "ui.debug"),
    ).toBe(true);
  });
});
