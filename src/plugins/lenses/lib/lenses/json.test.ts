import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../../core/lib/lenses/command";
import { jsonLens } from "./json";
import type { LensInput } from "../../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const OBJECT = [
  "{",
  '  "id": "call_01",',
  '  "model": "qwen3-32b",',
  '  "usage": { "input": 1200, "output": 340 },',
  '  "ok": true',
  "}",
].join("\n");

const ARRAY = [
  "[",
  '  { "name": "subtask-1", "status": "done" },',
  '  { "name": "subtask-2", "status": "open" }',
  "]",
].join("\n");

describe("printed JSON", () => {
  test("an object reads as its keys and their values", () => {
    const read = jsonLens.read(input("jq . call.json", OBJECT));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows).toHaveLength(4);
    expect(block.rows[0]?.primary).toBe("id");
    expect(block.rows[0]?.secondary).toBe("call_01");

    expect(block.rows[2]?.badge).toBe("{2 keys}");
    expect(read?.caption).toBe("4 keys");
  });

  test("an array of objects reads one row per item, named by the item itself", () => {
    const read = jsonLens.read(input("curl -s example.com/tasks", ARRAY));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows).toHaveLength(2);
    expect(block.rows[0]?.primary).toBe("subtask-1");
    expect(block.rows[0]?.secondary).toContain("done");
  });

  test("JSON that does not close is not read", () => {
    expect(jsonLens.match(input("cat broken.json", '{ "a": 1,'))).toBe(0);
  });
});
