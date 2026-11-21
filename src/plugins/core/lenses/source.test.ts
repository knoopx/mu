import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../lib/lenses/command";
import { sourceLens } from "./source";
import { MAX_SOURCE_LINES } from "../lib/lenses/budgets";
import type { LensInput } from "../lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const TS = [
  'import { describe, expect, test } from "bun:test";',
  "",
  "const open = () => screen(scene);",
  "",
  'describe("a plan pane", () => {',
  '  test("the lane stands ahead of the name it belongs to", async () => {',
  "    expect(gap).toBeGreaterThan(0);",
  "  });",
  "});",
].join("\n");

describe("a file printed by a command", () => {
  test("a sed window over a source file is that file's text", () => {
    const read = sourceLens.read(
      input("sed -n '40,80p' test/ui/planPane.test.tsx", TS),
    );
    const block = read?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected a quoted slice");

    expect(block.text).toBe(TS);
    expect(block.path).toBe("test/ui/planPane.test.tsx");
    expect(read?.consumed).toBe(TS.split("\n").length);
  });

  test("a file the command printed states no figures about its own length", () => {
    const read = sourceLens.read(input("cat src/a.ts", TS));
    expect(read?.caption).toBe("");

    const many = Array.from(
      { length: 40 },
      (_, i) => `export const x${String(i)} = 1;`,
    ).join("\n");
    const long = sourceLens.read(input("cat src/a.ts", many));
    const block = long?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected a quoted slice");
    expect(block.text.split("\n")).toHaveLength(MAX_SOURCE_LINES);
    expect(long?.caption).toBe("");
  });

  test("a command that printed a file the highlighter has no colours for is left as text", () => {
    expect(
      sourceLens.match(
        input("cat notes.md", "# notes\n\nsome prose\nmore prose"),
      ),
    ).toBe(0);
    expect(
      sourceLens.match(input("cat tsconfig.json", '{\n  "a": 1,\n  "b": 2\n}')),
    ).toBe(0);
  });

  test("searching a file is not printing it", () => {
    const hits = ["src/a.ts:12:const gap = 1;", "src/b.ts:4:expect(gap)"].join(
      "\n",
    );
    expect(sourceLens.match(input("rg -n gap src", hits))).toBe(0);
    expect(sourceLens.match(input("grep -rn plan src", hits))).toBe(0);
  });

  test("two files named is one answer nobody can name", () => {
    expect(sourceLens.match(input("cat src/a.ts src/b.ts", TS))).toBe(0);
  });

  test("flags, scripts and globs are not the file", () => {
    const read = sourceLens.read(input("sed -n '1,9p' src/a.ts", TS));
    const block = read?.blocks[0];
    if (block?.kind !== "quote") throw new Error("expected a quoted slice");
    expect(block.path).toBe("src/a.ts");

    expect(sourceLens.match(input("cat src/*.ts", TS))).toBe(0);
  });

  test("a printer at the head of a pipeline is not the answer of the call", () => {
    const fileFirst = sourceLens.match(input("cat src/a.ts", TS));
    const piped = sourceLens.match(input("rg -n gap src", "src/a.ts:1:gap"));
    expect(fileFirst).toBeGreaterThan(0.8);
    expect(piped).toBe(0);
  });
});
