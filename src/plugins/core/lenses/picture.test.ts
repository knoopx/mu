import { describe, expect, test } from "bun:test";

import { callPhaseOf } from "../lib/lenses/call";
import { EMPTY_SHAPE } from "../lib/lenses/command";
import { pictureRule } from "./picture";
import type { CallShape } from "../lib/lenses/types";

const call = (over: Partial<CallShape> = {}): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "read",
    status: "ok",
    args: { path: "docs/screens/log.png" },
    path: "docs/screens/log.png",
    command: "",
    shape: EMPTY_SHAPE,

    output: "Read image file [image/png]",
    details: undefined,
    picture: { src: "base64bytes", mimeType: "image/png", bytes: 17_969 },
    ...over,
  };
  return { ...base, phase: callPhaseOf(base) };
};

describe("a picture a call answered with", () => {
  test("a call that came back with bytes is this rule's", () => {
    expect(pictureRule.match(call())).toBe(1);
  });

  test("a call that came back with text is not", () => {
    expect(pictureRule.match(call({ picture: undefined }))).toBe(0);
  });

  test("the picture is the answer, and pi's sentence about it is not printed", () => {
    const read = pictureRule.read(call());

    expect(read?.statement).toBe("");
    expect(read?.blocks).toEqual([
      {
        kind: "picture",
        src: "base64bytes",
        mimeType: "image/png",
        bytes: 17_969,
        title: "docs/screens/log.png",
      },
    ]);
  });

  test("the header names the file, its kind and its size", () => {
    expect(pictureRule.preview?.(call())).toBe(
      "docs/screens/log.png · image/png · 17.5KB",
    );
  });

  test("a picture with no file named under it is titled by what it is", () => {
    const read = pictureRule.read(call({ path: "", args: {} }));
    const block = read?.blocks[0];
    if (block?.kind !== "picture") throw new Error("expected a picture");

    expect(block.title).toBe("image/png");
  });
});
