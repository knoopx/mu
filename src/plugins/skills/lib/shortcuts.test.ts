import { expect, test } from "bun:test";

import {
  halfHints,
  PAGES_HINTS,
  PAGES_SHORTCUTS,
  REVISIONS_HINTS,
  REVISIONS_SHORTCUTS,
} from "./shortcuts";

const words = (shortcuts: readonly { desc: string }[]): string[] =>
  shortcuts.map((shortcut) => shortcut.desc);

const keys = (
  shortcuts: readonly { kbds: readonly (string | string[])[] }[],
): string[] =>
  shortcuts.flatMap((shortcut) =>
    shortcut.kbds.map((kbd) => (Array.isArray(kbd) ? kbd.join("+") : kbd)),
  );

test("each half names the half tab reaches, and never the half it stands in", () => {
  expect(words(PAGES_HINTS)).toEqual(["versions"]);
  expect(words(REVISIONS_HINTS)).toEqual(["pages"]);
});

test("one key moves the keyboard, and it is tab from both sides", () => {
  expect(keys(PAGES_SHORTCUTS)).toEqual(["tab"]);
  expect(keys(REVISIONS_SHORTCUTS)).toEqual(["tab"]);

  expect(
    new Set([...keys(PAGES_SHORTCUTS), ...keys(REVISIONS_SHORTCUTS)]).size,
  ).toBe(1);
});

test("the band's own table holds no other key", () => {
  expect(halfHints("pages")).toEqual(PAGES_HINTS);
  expect(halfHints("revisions")).toEqual(REVISIONS_HINTS);
});

test("the two halves print different lines", () => {
  expect(halfHints("pages")).not.toEqual(halfHints("revisions"));
});
