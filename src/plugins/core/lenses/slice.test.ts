import { describe, expect, test } from "bun:test";

import { callPhaseOf } from "../lib/lenses/call";
import { EMPTY_SHAPE } from "../lib/lenses/command";
import { sliceRule } from "./slice";
import type { CallShape } from "../lib/lenses/types";

const call = (
  args: Record<string, unknown>,
  over: Partial<Omit<CallShape, "args" | "phase">> = {},
): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "read",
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

const FILE = [
  "export function composerPanelRowsForHeight(",
  "  t: AdwaitaTheme,",
  "  height: number,",
  "): number {",
  "  return Math.floor((height - panelPad) / ROW_HEIGHT);",
  "}",
].join("\n");

describe("a file slice", () => {
  test("a call pointed at a file is its rule's", () => {
    expect(
      sliceRule.match(
        call({ path: "src/a.ts", offset: 1, limit: 6 }, { output: FILE }),
      ),
    ).toBe(1);
  });

  test("a call pointed at nothing is not", () => {
    expect(
      sliceRule.match(call({ pattern: "panelPad" }, { output: FILE })),
    ).toBe(0);
  });

  test("a call that answered with a picture stands down to the picture rule", () => {
    const withPicture = call(
      { path: "sky.jpg" },
      {
        output: "Read image file [image/jpeg]",
        picture: { src: "base64", mimeType: "image/jpeg", bytes: 1200 },
      },
    );
    expect(sliceRule.match(withPicture)).toBe(0);
  });

  test("the header says which lines came back, and the block is the file and nothing else", () => {
    const shape = call(
      { path: "src/a.ts", offset: 21, limit: 6 },
      { output: FILE },
    );

    expect(sliceRule.preview?.(shape)).toBe("src/a.ts · lines 21–26");
    const read = sliceRule.read(shape);
    expect(read?.statement).toBe("");
    expect(read?.blocks).toEqual([
      { kind: "quote", text: FILE, path: "src/a.ts" },
    ]);
  });

  test("pi's notice to the model is not part of the file", () => {
    const cut = call(
      { path: "src/a.ts", offset: 1, limit: 6 },
      { output: `${FILE}\n\n[6 more lines. Use offset=7 to continue.]` },
    );

    const read = sliceRule.read(cut);
    expect(read?.blocks[0]).toEqual({
      kind: "quote",
      text: FILE,
      path: "src/a.ts",
    });
    expect(sliceRule.preview?.(cut)).toBe("src/a.ts · lines 1–6");
  });

  test("a slice longer than the row paints holds its head, and no mark for the rest", () => {
    const long = Array.from(
      { length: 20 },
      (_, i) => `line ${String(i + 1)}`,
    ).join("\n");
    const read = sliceRule.read(call({ path: "src/a.ts" }, { output: long }));

    const block = read?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected a quoted slice");
    const lines = block.text.split("\n");

    expect(lines).toHaveLength(8);
    expect(lines[7]).toBe("line 8");
    expect(
      sliceRule.preview?.(call({ path: "src/a.ts" }, { output: long })),
    ).toBe("src/a.ts \u00b7 lines 1\u201320");
  });

  test("an answer that carries no lines still shows the slice, read from the project", () => {
    const shape = call(
      { path: "src/a.ts", offset: 3, limit: 4 },
      {
        output: "",
        readFile: () =>
          Array.from({ length: 10 }, (_, i) => `row ${String(i + 1)}`).join(
            "\n",
          ),
      },
    );

    const read = sliceRule.read(shape);
    expect(read?.blocks[0]).toEqual({
      kind: "quote",
      text: "row 3\nrow 4\nrow 5\nrow 6",
      path: "src/a.ts",
    });
    expect(sliceRule.preview?.(shape)).toBe("src/a.ts · lines 3–6");
  });

  test("a read that has not answered states the file, and draws no card", () => {
    const shape = call({ path: "src/a.ts" }, { status: "running" });

    expect(sliceRule.read(shape)).toEqual({ statement: "", blocks: [] });
    expect(sliceRule.preview?.(shape)).toBe("src/a.ts");
  });

  test("a call given a file, or edits, is changing that file, not reading it", () => {
    expect(
      sliceRule.match(call({ path: "src/a.ts", content: "x = 1;\n" })),
    ).toBe(0);
    expect(
      sliceRule.match(
        call({
          path: "src/a.ts",
          edits: [{ oldText: "x = 1;", newText: "x = 2;" }],
        }),
      ),
    ).toBe(0);
  });

  test("a read that stopped answers with its reason, printed like any stopped call", () => {
    const shape = call(
      { path: "gone.ts" },
      { status: "error", output: "File not found: /home/knoopx/gone.ts" },
    );

    const read = sliceRule.read(shape);
    expect(read?.blocks).toEqual([
      { kind: "print", text: "File not found: /home/knoopx/gone.ts" },
    ]);

    expect(sliceRule.preview?.(shape)).toBeNull();
  });
});
