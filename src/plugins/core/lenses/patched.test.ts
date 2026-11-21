import { describe, expect, test } from "bun:test";

import { callPhaseOf } from "../lib/lenses/call";
import { EMPTY_SHAPE } from "../lib/lenses/command";
import { patchRule } from "./patched";
import { MAX_PATCH_ROWS } from "../lib/agent/patchView";
import type { CallShape } from "../lib/lenses/types";

const call = (over: Partial<CallShape> = {}): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "edit",
    status: "ok",
    args: { path: "src/plugins/core/lib/composer/panelHeight.ts" },
    path: "src/plugins/core/lib/composer/panelHeight.ts",
    command: "",
    shape: EMPTY_SHAPE,
    output: "Successfully replaced 1 block(s).",
    details: undefined,
    ...over,
  };
  return { ...base, phase: callPhaseOf(base) };
};

const PATCH = [
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  "@@ -18,7 +18,9 @@",
  " export function composerPanelRowsForHeight(",
  "-  return Math.floor((height - panelPad) / ROW_HEIGHT);",
  "+  const chrome = panelChromeHeight(t, { rows: 0, hints: true });",
  "+  return Math.floor((height - chrome) / ROW_HEIGHT);",
  " }",
].join("\n");

const patchOf = (rows: number): string => {
  const lines = ["@@ -1,59 +1,59 @@"];
  while (lines.length < rows) {
    const at = String(lines.length);
    lines.push(`-row ${at}`);
    if (lines.length < rows) lines.push(`+row ${at} fixed`);
  }
  return lines.join("\n");
};

const LONG = patchOf(MAX_PATCH_ROWS + 20);

describe("a patch a call left", () => {
  test("a call that answers with a patch is this rule's, whatever tool it was", () => {
    expect(patchRule.match(call({ details: { patch: PATCH } }))).toBe(1);
    expect(
      patchRule.match(
        call({ tool: "some-plugin-tool", details: { patch: PATCH } }),
      ),
    ).toBe(1);
  });

  test("a call with no patch in its answer is not", () => {
    expect(patchRule.match(call())).toBe(0);
    expect(patchRule.match(call({ details: { patch: "   " } }))).toBe(0);
  });

  test("an edit whose patch has not landed shows the text it is writing", () => {
    const shape = call({
      status: "running",
      path: "src/a.ts",
      args: {
        path: "src/a.ts",
        edits: [
          {
            oldText: "const a = 1;",
            newText: "const a = 11;\nconst b = 22;\nconst c = 33;",
          },
          { oldText: "const d = 4;", newText: "const d = 44;\nconst e = 55;" },
        ],
      },
    });

    expect(patchRule.match(shape)).toBe(1);

    expect(patchRule.read(shape)?.blocks).toEqual([
      { kind: "quote", text: "const d = 44;\nconst e = 55;", path: "src/a.ts" },
    ]);

    const line = patchRule.preview?.(shape) ?? "";
    expect(line).toBe("src/a.ts \u00b7 2 edits");
    expect(line).not.toContain("editi");
  });

  test("a running edit follows the pen, and a finished one reads from the top", () => {
    const incoming = call({
      status: "running",
      args: {
        path: "src/a.ts",
        edits: [
          {
            oldText: "x",
            newText: Array.from(
              { length: 20 },
              (_, i) => `new ${String(i + 1)}`,
            ).join("\n"),
          },
        ],
      },
    });
    const block = patchRule.read(incoming)?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected the incoming text");
    const lines = block.text.split("\n");
    expect(lines).toHaveLength(12);
    expect(lines[0]).toBe("new 9");
    expect(lines[11]).toBe("new 20");
  });

  test("a running call that has already published a patch shows the patch", () => {
    const shape = call({ status: "running", details: { patch: PATCH } });

    expect(patchRule.match(shape)).toBe(1);
    expect(patchRule.read(shape)?.blocks[0]).toEqual({
      kind: "patch",
      patch: PATCH,
      fileHeader: false,
    });
  });

  test("an edit that ended without making a patch prints the reason it did not", () => {
    const shape = call({
      status: "error",
      output: "No changes: oldText and newText are identical",
      args: {
        path: "src/a.ts",
        edits: [{ oldText: "x = 1;", newText: "x = 1;" }],
      },
    });

    expect(patchRule.read(shape)?.blocks).toEqual([
      { kind: "print", text: "No changes: oldText and newText are identical" },
    ]);
  });

  test("the card is the patch, and it names its own files because the header names one", () => {
    const read = patchRule.read(call({ details: { patch: PATCH } }));

    expect(read?.statement).toBe("");
    expect(read?.blocks).toEqual([
      { kind: "patch", patch: PATCH, fileHeader: false },
    ]);
  });

  test("the header names the file and counts the patch's lines not", () => {
    const short = call({ details: { patch: PATCH } });
    expect(patchRule.preview?.(short)).toBe(
      "src/plugins/core/lib/composer/panelHeight.ts",
    );

    const long = call({ details: { patch: LONG } });
    expect(patchRule.preview?.(long)).toBe(
      "src/plugins/core/lib/composer/panelHeight.ts",
    );
  });
});

const CHECK_SOURCE = ["const x = 1;", "const y = x + z;"].join("\n");

const CHECK_DIAGNOSTICS = [
  {
    file: "src/a.ts",
    line: 2,
    column: 11,
    code: "TS2304",
    severity: "error",
    message: "Cannot find name 'z'.",
  },
  {
    file: "src/b.ts",
    line: 7,
    column: 7,
    severity: "warning",
    message: "'x' is declared but its value is never read.",
  },
];

function checked(over: Partial<CallShape> = {}): CallShape {
  const shape = {
    ...call({
      path: "src/a.ts",
      args: { path: "src/a.ts" },
      details: { patch: PATCH, diagnostics: CHECK_DIAGNOSTICS },
      ...over,
    }),
    readFile: (path: string) => (path === "src/a.ts" ? CHECK_SOURCE : null),
  };
  return shape;
}

describe("the findings a call carries about the file it wrote", () => {
  test("the patch card gains the findings under it", () => {
    const read = patchRule.read(checked());
    const kinds = read?.blocks.map((block) => block.kind);

    expect(kinds).toEqual(["patch", "findings"]);
  });

  test("each finding is stood on the line it names, in the file it was found in", () => {
    const block = patchRule.read(checked())?.blocks[1];
    if (block?.kind !== "findings") throw new Error("expected the findings");

    expect(block.path).toBe("src/a.ts");
    expect(block.marks[0]).toMatchObject({
      source: "const y = x + z;",
      start: 10,
      length: 1,
    });
    expect(block.marks[1]).toMatchObject({
      file: "src/b.ts",
      place: "src/b.ts:7:7",
      source: "",
    });
  });

  test("a patch with nothing found in it stays one block", () => {
    const wrote = call({
      path: "src/a.ts",
      args: { path: "src/a.ts" },
      details: { patch: PATCH, diagnostics: [] },
    });

    expect(patchRule.read(wrote)?.blocks.map((block) => block.kind)).toEqual([
      "patch",
    ]);
    expect(
      patchRule.preview?.(
        call({
          path: "src/a.ts",
          args: { path: "src/a.ts" },
          details: { patch: PATCH },
        }),
      ),
    ).toBe("src/a.ts");
  });

  test("the header states what the checkers said, in their words", () => {
    expect(patchRule.preview?.(checked())).toBe(
      "src/a.ts \u00b7 1 error \u00b7 1 warning",
    );

    expect(
      patchRule.preview?.(
        checked({
          details: {
            patch: PATCH,
            diagnostics: [
              { file: "src/a.ts", line: 2, code: "F401", message: "unused" },
            ],
          },
        }),
      ),
    ).toBe("src/a.ts \u00b7 1 finding");
  });
});
