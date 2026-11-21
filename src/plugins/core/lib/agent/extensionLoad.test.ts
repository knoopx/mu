import { describe, expect, test } from "bun:test";

import {
  droppedExtensionMessageOf,
  droppedExtensionsOf,
} from "./extensionLoad";

const loaderOf = (errors?: readonly { path: string; error: string }[]) => ({
  getExtensions: () => ({ errors }),
});

describe("what a session says about the extensions it did not get", () => {
  test("a loader that dropped nothing adds nothing", () => {
    expect(droppedExtensionsOf(loaderOf([]))).toEqual([]);
    expect(droppedExtensionsOf(loaderOf())).toEqual([]);
  });

  test("every dropped extension becomes an error naming itself and its reason", () => {
    const dropped = droppedExtensionsOf(
      loaderOf([
        {
          path: "<inline:2>",
          error: "Extension runtime not initialized.",
        },
        {
          path: "/home/me/.pi/extensions/idea.ts",
          error: "Cannot find module 'zod'",
        },
      ]),
    );

    expect(dropped.map((diagnostic) => diagnostic.type)).toEqual([
      "error",
      "error",
    ]);
    expect(dropped[0]!.message).toContain("<inline:2>");
    expect(dropped[0]!.message).toContain("Extension runtime not initialized.");
    expect(dropped[1]!.message).toContain("Cannot find module 'zod'");
  });

  test("the message says what the person loses, not only what threw", () => {
    const message = droppedExtensionMessageOf("<inline:2>", "boom");
    expect(message).toContain("did not load");
    expect(message).toContain("missing from this session");
  });
});
