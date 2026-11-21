import { describe, expect, test } from "vitest";

import { callAnswerOf, callPreviewOf, callRuleFor } from "./engine";
import { callPhaseOf } from "../../core/lib/lenses/call";
import { EMPTY_SHAPE, lexicalShapeOf } from "../../core/lib/lenses/command";
import { coveredCommand, lensTable, ruleCovers, ruleTable } from "./registry";
import type { CallShape } from "../../core/lib/lenses/types";

const call = (over: Partial<CallShape>): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "bash",
    status: "ok",
    args: {},
    path: "",
    command: "",
    shape: EMPTY_SHAPE,
    output: "",
    details: undefined,
    ...over,
  };
  return { ...base, phase: callPhaseOf(base) };
};

const lensIds = (): string[] => lensTable().map((lens) => lens.id);
const ruleIds = (): string[] => ruleTable().map((rule) => rule.id);

const REGISTERED_LENSES = [
  "patch",
  "change",
  "commit",
  "stat",
  "diagnostics",
  "tests",
  "search",
  "listing",
  "paths",
  "commits",
  "json",
  "checklist",
  "source",
  "columns",
];

const LISTING = [
  "total 4",
  "drwxr-xr-x 1 knoopx users  26 sep 13 03:54 .",
  "-rw-r--r-- 1 knoopx users 122 sep 13 03:54 plan.json",
].join("\n");

describe("the gate", () => {
  test("it claims any call, because the registered rules read shapes and not tools", () => {
    expect(
      [
        "bash",
        "read",
        "write",
        "edit",
        "vcs-log",
        "github-pr",
        "apply_patch",
      ].every(coveredCommand),
    ).toBe(true);
    expect(coveredCommand("BASH")).toBe(true);
  });

  test("a rule is never offered a call whose tool it did not name", () => {
    const search = ruleTable().find((rule) => rule.id === "search-output");
    expect(search ?? null).not.toBeNull();
    expect(ruleCovers(search!, "grep")).toBe(true);
    expect(ruleCovers(search!, "ls")).toBe(false);

    const slice = ruleTable().find((rule) => rule.id === "file-slice");
    expect(slice ?? null).not.toBeNull();
    expect(ruleCovers(slice!, "anything")).toBe(true);
  });
});

describe("the order the table runs in", () => {
  test("every reader the plugins registered is in the table, once", () => {
    expect(new Set(lensIds())).toEqual(new Set(REGISTERED_LENSES));
    expect(lensIds().length).toBe(REGISTERED_LENSES.length);
    expect(new Set(ruleIds())).toEqual(
      new Set([
        "picture",
        "patch-left",
        "file-written",
        "file-slice",
        "search-output",
        "path-list",
      ]),
    );
  });

  test("a patch is read before the grid its own header would satisfy", () => {
    const at = lensIds();
    const before = (first: string, second: string): void => {
      expect(at.indexOf(first)).toBeLessThan(at.indexOf(second));
    };
    before("patch", "columns");
    before("change", "columns");
    before("stat", "columns");
    before("listing", "paths");
    before("paths", "columns");
    before("checklist", "columns");
    before("source", "columns");
    before("search", "paths");
  });

  test("a rule that names a tool is offered the call before a rule that names a shape", () => {
    const at = ruleIds();
    for (const named of ["search-output", "path-list"]) {
      for (const shape of [
        "picture",
        "patch-left",
        "file-written",
        "file-slice",
      ]) {
        expect(at.indexOf(named)).toBeLessThan(at.indexOf(shape));
      }
    }
  });
});

describe("a whole call, read by a rule", () => {
  test("a command's printed answer is read by the lenses, not by a rule", () => {
    const answer = callAnswerOf(
      call({
        command: "ls -la state/",
        shape: lexicalShapeOf("ls -la state/"),
        output: LISTING,
      }),
    );

    expect(answer?.readBy).toEqual(["listing"]);
    expect(answer?.parts[0]?.kind).toBe("lens");
  });

  test("a command still streaming is not read: its tally is not finished printing", () => {
    expect(
      callAnswerOf(
        call({
          status: "running",
          command: "ls -la state/",
          shape: lexicalShapeOf("ls -la state/"),
          output: LISTING,
        }),
      ),
    ).toBeNull();
  });

  test("a picture read is the picture rule's, not the slice rule's", () => {
    const shape = call({
      tool: "read",
      args: { path: "sky.jpg" },
      path: "sky.jpg",
      output: "Read image file [image/jpeg]",
      picture: { src: "b64", mimeType: "image/jpeg", bytes: 4096 },
    });

    expect(callRuleFor(shape)?.id).toBe("picture");
    expect(callAnswerOf(shape)?.readBy).toEqual(["picture"]);
  });

  test("a call that is still being written is read from its arguments, not its answer", () => {
    const writing = call({
      tool: "write",
      status: "running",
      path: "src/a.ts",
      args: { path: "src/a.ts", content: "one\ntwo\nthree\n" },
    });

    expect(callAnswerOf(writing)?.readBy).toEqual(["file-written"]);

    expect(callPreviewOf(writing)).toBe("src/a.ts");
  });

  test("a tool-named rule reads its own call, not the shape rule that also matches it", () => {
    const grep = call({
      tool: "grep",
      args: { pattern: "panelPad", path: "src" },
      path: "src",
      output: "panelChrome.ts:34: export const panelPad = t.space.sm;",
    });
    expect(callRuleFor(grep)?.id).toBe("search-output");

    const ls = call({
      tool: "ls",
      args: { path: "src" },
      path: "src",
      output: "components/\nplugin.tsx",
    });
    expect(callRuleFor(ls)?.id).toBe("path-list");
    expect(callAnswerOf(ls)?.readBy).toEqual(["path-list"]);
  });

  test("a call nothing can read answers null, and the row prints its text", () => {
    expect(
      callAnswerOf(call({ tool: "read", output: "no lines here", args: {} })),
    ).toBeNull();
    expect(
      callAnswerOf(
        call({ command: "cat notes.txt", output: "just a sentence." }),
      ),
    ).toBeNull();
  });
});
