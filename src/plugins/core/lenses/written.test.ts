import { describe, expect, test } from "bun:test";

import { callPhaseOf } from "../lib/lenses/call";
import { EMPTY_SHAPE } from "../lib/lenses/command";
import { writtenRule } from "./written";
import type { CallShape } from "../lib/lenses/types";

const call = (
  args: Record<string, unknown>,
  over: Partial<Omit<CallShape, "args" | "phase">> = {},
): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "write",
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
  "export function panelChromeHeight(",
  "  t: AdwaitaTheme,",
  "  slots: { rows: number; hints: boolean },",
  "): number {",
  "  return panelPad(t) * 2;",
  "}",
].join("\n");

describe("a file being written", () => {
  test("a call given a path and a file is this rule's", () => {
    expect(writtenRule.match(call({ path: "src/a.ts", content: FILE }))).toBe(
      1,
    );
  });

  test("a call with no file in it is not", () => {
    expect(writtenRule.match(call({ path: "src/a.ts" }))).toBe(0);
    expect(writtenRule.match(call({ path: "src/a.ts", content: "   " }))).toBe(
      0,
    );
  });

  test("a finished write reads from the top, the way the file would be read", () => {
    const read = writtenRule.read(call({ path: "src/a.ts", content: FILE }));

    expect(read?.blocks).toEqual([
      { kind: "quote", text: FILE, path: "src/a.ts" },
    ]);
    expect(
      writtenRule.preview?.(call({ path: "src/a.ts", content: FILE })),
    ).toBe("src/a.ts");
  });

  test("a markdown file is a document block, and every other file is code", () => {
    const doc = ["## What a panel owns", "", "One band, one measure."].join(
      "\n",
    );

    expect(
      writtenRule.read(call({ path: "docs/panels.md", content: doc }))
        ?.blocks[0],
    ).toEqual({ kind: "document", text: doc, path: "docs/panels.md" });

    expect(
      writtenRule.read(call({ path: "README.markdown", content: doc }))
        ?.blocks[0]?.kind,
    ).toBe("document");
    expect(
      writtenRule.read(call({ path: "src/a.ts", content: doc }))?.blocks[0]
        ?.kind,
    ).toBe("quote");
  });

  test("a write still arriving shows the lines the pen is on, and says so", () => {
    const shape = call(
      { path: "src/a.ts", content: FILE },
      { status: "running" },
    );

    expect(writtenRule.read(shape)?.blocks[0]).toEqual({
      kind: "quote",
      text: FILE,
      path: "src/a.ts",
    });

    expect(writtenRule.preview?.(shape)).toBe("src/a.ts");
    expect(writtenRule.preview?.(shape)).not.toContain("writing");
  });

  test("while it streams the tail is shown, because that is where the pen is", () => {
    const long = Array.from(
      { length: 20 },
      (_, i) => `line ${String(i + 1)}`,
    ).join("\n");
    const shape = call(
      { path: "src/big.ts", content: long },
      { status: "running" },
    );

    const block = writtenRule.read(shape)?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected a quoted file");
    const lines = block.text.split("\n");
    expect(lines[0]).toBe("line 9");
    expect(lines[11]).toBe("line 20");
    expect(writtenRule.preview?.(shape)).toBe("src/big.ts");
  });

  test("a long file names the file and counts none of its lines", () => {
    const long = Array.from(
      { length: 30 },
      (_, i) => `line ${String(i + 1)}`,
    ).join("\n");
    const shape = call({ path: "src/big.ts", content: long });

    expect(writtenRule.preview?.(shape)).toBe("src/big.ts");
    const block = writtenRule.read(shape)?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected a quoted file");
    expect(block.text.split("\n")).toHaveLength(12);
    expect(block.text.startsWith("line 1")).toBe(true);
  });

  test("a write that stopped shows its text and its reason, in that order", () => {
    const shape = call(
      { path: "src/a.ts", content: FILE },
      { status: "error", output: "EACCES: permission denied, open 'src/a.ts'" },
    );

    expect(writtenRule.read(shape)?.blocks.map((block) => block.kind)).toEqual([
      "quote",
      "print",
    ]);
  });

  test("the shape is this rule's whatever the tool is called", () => {
    const other = call(
      { path: "notes.md", file_text: "# Notes\n\nfirst line\n" },
      { tool: "create_file" },
    );

    expect(writtenRule.match(other)).toBe(1);
    expect(writtenRule.preview?.(other)).toBe("notes.md");
  });

  test("tabs are widened, and a blank tail is not part of the file", () => {
    const shape = call({
      path: "src/a.ts",
      content: "function a() {\n\treturn 1;\n}\n\n\n",
    });
    const block = writtenRule.read(shape)?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected a quoted file");

    expect(block.text).toBe("function a() {\n  return 1;\n}");
    expect(writtenRule.preview?.(shape)).toBe("src/a.ts");
  });
});

const CHECKED = [
  {
    file: "src/a.ts",
    line: 5,
    column: 3,
    code: "TS2304",
    severity: "error",
    message: "Cannot find name 'panelPd'.",
  },
];

describe("the findings a check left on the file a call wrote", () => {
  const wrote = (diagnostics: unknown) =>
    call(
      { path: "src/a.ts", content: FILE },
      {
        output:
          "file written\ntsc --noEmit reported:\nsrc/a.ts(5,3): error TS2304: Cannot find name 'panelPd'.",
        details: diagnostics === undefined ? undefined : { diagnostics },
        readFile: () => FILE,
      },
    );

  test("the file keeps its card and the findings stand under it", () => {
    const read = writtenRule.read(wrote(CHECKED));

    expect(read?.blocks.map((block) => block.kind)).toEqual([
      "quote",
      "findings",
    ]);
  });

  test("each finding is stood on the line the checker named", () => {
    const block = writtenRule.read(wrote(CHECKED))?.blocks[1];
    if (block?.kind !== "findings") throw new Error("expected the findings");

    expect(block.path).toBe("src/a.ts");
    expect(block.marks[0]).toMatchObject({
      source: "  return panelPad(t) * 2;",
      start: 2,
      length: 6,
    });
  });

  test("the header says what the checker said, and the write still counts no lines", () => {
    expect(writtenRule.preview?.(wrote(CHECKED))).toBe("src/a.ts · 1 error");
    expect(writtenRule.preview?.(wrote(undefined))).toBe("src/a.ts");
  });

  test("a write still streaming carries no findings", () => {
    const running = call(
      { path: "src/a.ts", content: FILE },
      { status: "running" },
    );

    expect(writtenRule.preview?.(running)).toBe("src/a.ts");
    expect(
      writtenRule.read(running)?.blocks.map((block) => block.kind),
    ).toEqual(["quote"]);
  });
});
