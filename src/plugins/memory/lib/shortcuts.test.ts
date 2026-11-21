import { expect, test } from "bun:test";

import {
  halfHints,
  RECORDS_HINTS,
  RECORDS_SHORTCUTS,
  VERSIONS_HINTS,
  VERSIONS_SHORTCUTS,
} from "./shortcuts";

const words = (shortcuts: { desc: string }[]): string[] =>
  shortcuts.map((shortcut) => shortcut.desc);
const keys = (
  shortcuts: readonly { kbds: readonly (string | string[])[] }[],
): string[] =>
  shortcuts.flatMap((shortcut) =>
    shortcut.kbds.map((kbd) => (Array.isArray(kbd) ? kbd.join("+") : kbd)),
  );

test("each half names the half tab reaches, and never the half it stands in", () => {
  expect(words(RECORDS_HINTS)).toEqual(["versions"]);
  expect(words(VERSIONS_HINTS)).toEqual(["records"]);
});

test("one key moves the keyboard, and it is tab from both sides", () => {
  expect(keys(RECORDS_SHORTCUTS)).toEqual(["tab"]);
  expect(keys(VERSIONS_SHORTCUTS)).toEqual(["tab"]);
});

test("the band's own table holds no other key", () => {
  expect(halfHints("records")).toEqual(RECORDS_HINTS);
  expect(halfHints("versions")).toEqual(VERSIONS_HINTS);
  expect(
    new Set([...keys(RECORDS_SHORTCUTS), ...keys(VERSIONS_SHORTCUTS)]).size,
  ).toBe(1);
});

test("the two halves print different lines", () => {
  expect(halfHints("records")).not.toEqual(halfHints("versions"));
});
