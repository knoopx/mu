import { expect, test } from "bun:test";

import {
  DOMAIN_HINTS,
  DOMAIN_SHORTCUTS,
  REVISIONS_HINTS,
  REVISIONS_SHORTCUTS,
  RULES_HINTS,
  RULES_SHORTCUTS,
  halfHints,
  matchLevelKey,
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
  expect(words(RULES_HINTS)).toEqual(["revisions", "back"]);
  expect(words(REVISIONS_HINTS)).toEqual(["rules", "back"]);
});

test("one key moves the keyboard, and it is tab from both sides", () => {
  expect(keys(RULES_SHORTCUTS)).toEqual(["tab", "backspace"]);
  expect(keys(REVISIONS_SHORTCUTS)).toEqual(["tab", "backspace"]);

  expect(words(RULES_HINTS)).toContain("back");
  expect(words(REVISIONS_HINTS)).toContain("back");
});

test("the two halves print different lines", () => {
  expect(halfHints("rules", "rules")).not.toEqual(
    halfHints("rules", "revisions"),
  );
  expect(halfHints("rules", "rules")).toEqual(RULES_HINTS);
  expect(halfHints("rules", "revisions")).toEqual(REVISIONS_HINTS);
});

test("the domain level takes the step down and prints no way back, because there is none", () => {
  expect(words(DOMAIN_HINTS)).toEqual(["rules"]);
  expect(keys(DOMAIN_SHORTCUTS)).toEqual(["tab"]);

  expect(halfHints("domains", "rules")).toEqual(DOMAIN_HINTS);
  expect(halfHints("domains", "revisions")).toEqual(DOMAIN_HINTS);
});

test("Tab spends one press: the panel answers it nowhere over the rules band", () => {
  expect(matchLevelKey("domains", "tab", {})).toBe("descend");
  expect(matchLevelKey("rules", "tab", {})).toBe("");
  expect(matchLevelKey("rules", "backspace", {})).toBe("back");

  expect(matchLevelKey("rules", "enter", {})).toBe("");
  expect(matchLevelKey("rules", "delete", {})).toBe("");
  expect(matchLevelKey("rules", "up", {})).toBe("");
});
