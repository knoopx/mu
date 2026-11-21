import { describe, expect, test } from "vitest";
import type { DiffToken } from "adwaita-gpuix";

import { highlightLines, MAX_DOC_CHARS } from "./parse";

const SOURCE = `// what the board shows
export function board(name: string): number {
  return name.length;
}`;

const lineKinds = (lines: readonly DiffToken[][]): string[] =>
  lines.map((runs) => runs.map((run) => run.kind).join(" "));

describe("reading a document for its colours", () => {
  test("a document is answered as runs, one list per line", async () => {
    const lines = await highlightLines(SOURCE, "typescript");
    expect(lines).not.toBeNull();
    const held = lines!;

    expect(held.length).toBe(4);
    expect(
      held.map((runs) => runs.map((run) => run.text).join("")).join("\n"),
    ).toBe(SOURCE);
  });

  test("a comment reads as a comment, a keyword as a keyword", async () => {
    const lines = await highlightLines(SOURCE, "typescript");
    const kinds = lineKinds(lines!);

    expect(kinds[0]).toBe("comment");
    expect(kinds[1]!).toContain("keyword");
    expect(kinds[1]!).toContain("function");
  });

  test("nothing is read for a document too large to carry", async () => {
    expect(await highlightLines("", "typescript")).toBeNull();
    expect(
      await highlightLines("x".repeat(MAX_DOC_CHARS + 1), "typescript"),
    ).toBeNull();
  });

  test("one document is read once, whoever asks again", async () => {
    const first = await highlightLines(SOURCE, "typescript");
    expect(await highlightLines(SOURCE, "typescript")).toBe(first);
  });
});
