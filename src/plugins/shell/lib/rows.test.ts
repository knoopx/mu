import { describe, expect, test } from "bun:test";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import type { ShellRun } from "../types";
import { dropNoticeOf, shellRows, shellStatusText } from "./rows";

const run = (command: string, agoMinutes: number): ShellRun => ({
  command,
  ts: Date.now() - agoMinutes * 60_000,
});

const keysOf = (rows: ReturnType<typeof shellRows>): string[] =>
  rows.map((row) => row.key);

const option = (
  row: ComposerPanelRow,
): Extract<ComposerPanelRow, { kind: "option" }> => {
  expect(row.kind).toBe("option");
  return row as Extract<ComposerPanelRow, { kind: "option" }>;
};

describe("the shell band's rows", () => {
  test("the line being typed stands first and says it will run", () => {
    const rows = shellRows([run("jj log", 1)], "bun test");

    expect(rows[0]).toEqual({
      kind: "option",
      key: "bun test",
      label: "bun test",
      icon: "terminal",
      figures: [{ text: "run", chip: true }],
    });
  });

  test("with nothing typed, the list is the lines this folder ran", () => {
    const rows = shellRows(
      [run("jj diff --stat", 1), run("bun test", 30), run("jj log", 90)],
      "",
    );

    expect(keysOf(rows)).toEqual(["jj diff --stat", "bun test", "jj log"]);
    expect(option(rows[0]!).icon).toBeUndefined();
    expect(option(rows[0]!).figures?.at(-1)?.text).toBe("1m");
  });

  test("typing narrows the older lines, and the typed line is not listed twice", () => {
    const rows = shellRows(
      [run("jj log", 1), run("bun test test/ui", 30), run("jj diff", 60)],
      "bun test test/ui",
    );

    expect(keysOf(rows)).toEqual(["bun test test/ui"]);
    expect(option(rows[0]!).figures).toEqual([{ text: "run", chip: true }]);
  });

  test("a line is listed once however often the folder ran it", () => {
    const rows = shellRows([run("bun test", 1), run("bun test", 40)], "");

    expect(keysOf(rows)).toEqual(["bun test"]);
  });

  test("the count line says what the band holds", () => {
    expect(shellStatusText(3, "", 3)).toBe("3 commands run from this folder");
    expect(shellStatusText(3, "jj", 1)).toBe("1 of 3 commands");
  });

  test("a band that has run nothing counts nothing", () => {
    expect(shellStatusText(0, "", 0)).toBeUndefined();
    expect(shellStatusText(0, "jj", 1)).toBeUndefined();
  });

  test("the drop notice names the line that went, or the line that was never run", () => {
    expect(dropNoticeOf({ command: "jj diff --stat", gone: true })).toBe(
      '"jj diff --stat" is gone from this folder\'s lines',
    );
    expect(dropNoticeOf({ command: "jj diff", gone: false })).toBe(
      'this folder never ran "jj diff"',
    );
  });

  test("the drop notice keeps a long line short, and on one row", () => {
    const long = dropNoticeOf({
      command: "bun test src/plugins/shell/test/shellPanel.test.tsx --watch",
      gone: true,
    });

    expect(long).toContain("…");
    expect(long).not.toContain("--watch");

    const folded = dropNoticeOf({
      command: "bun test\n  && jj diff",
      gone: true,
    });
    expect(folded).toContain('"bun test && jj diff"');
  });
});
