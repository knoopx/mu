import { describe, expect, test } from "bun:test";

import { callPhaseOf } from "../lib/lenses/call";
import { EMPTY_SHAPE } from "../lib/lenses/command";
import { searchRule } from "./searched";
import type { ToolPaintRow } from "../lib/ui/toolRowPaint";
import type { CallShape } from "../lib/lenses/types";

const call = (
  args: Record<string, unknown>,
  over: Partial<Omit<CallShape, "args" | "phase">> = {},
): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "grep",
    status: "ok",
    args,
    path: typeof args.path === "string" ? args.path : "",
    command: "",
    shape: EMPTY_SHAPE,
    output: "",
    details: undefined,
    ...over,
  };
  return { ...base, phase: callPhaseOf(base) };
};

const rowsOf = (call: CallShape): ToolPaintRow[] => {
  const read = searchRule.read(call);
  const block = read?.blocks.find((part) => part.kind === "rows");
  if (block?.kind !== "rows") throw new Error("expected a block of hit rows");
  return [...block.rows];
};

const HITS = [
  "panelChrome.ts:34: export const panelPad = t.space.sm;",
  "panelHeight.ts:12: const pad = panelPad + panelPadY;",
  "panelChrome.ts:60: padding: panelPad,",
].join("\n");

describe("the hits of a grep call", () => {
  test("a grep call is this rule's, and a command's search is not", () => {
    expect(searchRule.match(call({ pattern: "panelPad", path: "src" }))).toBe(
      1,
    );

    expect(searchRule.match(call({ pattern: "x" }, { tool: "bash" }))).toBe(0);
  });

  test("of the project itself: the header counts the hits and the rows are the hits", () => {
    const shape = call({ pattern: "panelPad" }, { output: HITS });

    expect(searchRule.preview?.(shape)).toBe(
      "panelPad \u00b7 3 hits \u00b7 2 files",
    );
    const rows = rowsOf(shape);
    expect(rows).toHaveLength(3);
    expect(rows[0]?.primary).toBe("export const panelPad = t.space.sm;");
    expect(rows[0]?.secondary).toBe("panelChrome.ts:34");
    expect(rows.every((row) => row.id === undefined)).toBe(true);
    expect(rows[0]?.file).toEqual({ path: "panelChrome.ts", line: 34 });
  });

  test("a search of a folder puts that folder back in front of every path it printed", () => {
    const shape = call(
      { pattern: "panelPad", path: "src/lib/composer" },
      { output: HITS },
    );

    expect(searchRule.preview?.(shape)).toBe(
      "panelPad \u00b7 in src/lib/composer \u00b7 3 hits \u00b7 2 files",
    );
    const rows = rowsOf(shape);
    expect(rows[0]?.secondary).toBe("src/lib/composer/panelChrome.ts:34");
    expect(rows[0]?.file).toEqual({
      path: "src/lib/composer/panelChrome.ts",
      line: 34,
    });
  });

  test("a search of one file names that file on every hit, and every row points at it", () => {
    const shape = call(
      { pattern: "panelPad", path: "src/lib/composer/panelChrome.ts" },
      {
        output: [
          "panelChrome.ts:34: export const panelPad = t.space.sm;",
          "panelChrome.ts:60: padding: panelPad,",
        ].join("\n"),
      },
    );

    const rows = rowsOf(shape);
    expect(rows[0]?.file).toEqual({
      path: "src/lib/composer/panelChrome.ts",
      line: 34,
    });
    expect(rows[1]?.file?.path).toBe("src/lib/composer/panelChrome.ts");
  });

  test("the neighbours a `context` call stamped with `path-12-` belong to the hit under them", () => {
    const shape = call(
      { pattern: "panelPad", context: 1 },
      {
        output: [
          "panelChrome.ts-33- // the band pads itself by one unit",
          "panelChrome.ts:34: export const panelPad = t.space.sm;",
          "panelChrome.ts-35- ",
        ].join("\n"),
      },
    );

    const rows = rowsOf(shape);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.members).toHaveLength(1);
    expect(rows[0]?.members?.[0]?.trim()).toBe(
      "// the band pads itself by one unit",
    );
  });

  test("nothing found is a figure on the header, not a card around an absence", () => {
    const shape = call(
      { pattern: "panelPadd" },
      { output: "No matches found" },
    );

    expect(searchRule.read(shape)).toEqual({ statement: "", blocks: [] });
    expect(searchRule.preview?.(shape)).toBe("panelPadd \u00b7 no matches");
  });

  test("a call still running states the pattern and waits: an answer arriving has no count yet", () => {
    const shape = call(
      { pattern: "panelPad", path: "src" },
      {
        status: "running",
        output: "panelChrome.ts:34: export const panelPad = t.space.sm;",
      },
    );

    expect(searchRule.read(shape)).toEqual({ statement: "", blocks: [] });

    expect(searchRule.preview?.(shape)).toBe("panelPad \u00b7 in src");
    expect(searchRule.preview?.(shape)).not.toContain("searching");
  });

  test("a cut answer says so on the header, and its bracketed notice is not printed again", () => {
    const shape = call(
      { pattern: "panelPad", limit: 2 },
      {
        output: `${HITS.split("\n").slice(0, 2).join("\n")}\n\n[2 matches limit reached. Use limit=4 for more, or refine pattern]`,
        details: { matchLimitReached: 2 },
      },
    );

    expect(searchRule.preview?.(shape)).toBe(
      "panelPad \u00b7 2 hits \u00b7 2 files \u00b7 limit reached",
    );
    const read = searchRule.read(shape);
    expect(read?.blocks.map((block) => block.kind)).toEqual(["rows"]);
  });

  test("a call that stopped prints its reason, the way a stopped read does", () => {
    const shape = call(
      { pattern: "panelPad", path: "nope" },
      { status: "error", output: "Path not found: /home/knoopx/nope" },
    );

    expect(searchRule.read(shape)?.blocks).toEqual([
      { kind: "print", text: "Path not found: /home/knoopx/nope" },
    ]);
    expect(searchRule.preview?.(shape)).toBe(
      "panelPad \u00b7 in nope \u00b7 failed",
    );
  });

  test("a folder outside the window's own names files the log cannot open, and says so as text", () => {
    const shape = call(
      { pattern: "panelPad", path: "/tmp/elsewhere" },
      { output: HITS },
    );

    const rows = rowsOf(shape);

    expect(rows[0]?.file).toEqual({ path: "", line: 34 });
    expect(rows[0]?.secondary).toBe("panelChrome.ts:34");
    expect(searchRule.preview?.(shape)).toBe(
      "panelPad \u00b7 in /tmp/elsewhere \u00b7 3 hits \u00b7 2 files",
    );
  });
});
