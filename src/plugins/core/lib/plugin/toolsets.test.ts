import { describe, expect, test } from "bun:test";

import {
  addToolsets,
  declarationCharsOf,
  toolLineOf,
  toolsetsOf,
  toolsetToolsOf,
  type ToolsetIndex,
} from "./toolsets";

const fresh = (): ToolsetIndex => new Map();

const tool = (name: string, summary = `what ${name} does`) => ({
  name,
  summary,
});

const VCS = { name: "vcs", summary: "the jj working copy: history and diffs" };
const FIGURES = { name: "figures", summary: "a chart, a diagram, a map" };
const RECORDS = {
  name: "public-records",
  summary: "a register you can look up in",
};

describe("declaring toolsets", () => {
  test("a tool that names no toolset is core, and the index never hears of it", () => {
    const index = fresh();
    addToolsets(index, "core", tool("bash"), undefined);
    addToolsets(index, "core", tool("read"), []);
    expect(toolsetsOf(index)).toEqual([]);
  });

  test("two tools naming one toolset are one group, in registration order", () => {
    const index = fresh();
    addToolsets(index, "vcs", tool("vcs-log", "read the change log"), [VCS]);
    addToolsets(index, "vcs", tool("vcs-file-diff", "diff one file"), [VCS]);
    expect(toolsetsOf(index)).toEqual([
      {
        ...VCS,
        tools: [
          { name: "vcs-log", summary: "read the change log" },
          { name: "vcs-file-diff", summary: "diff one file" },
        ],
        size: 0,
      },
    ]);
  });

  test("a group's size is the sum of what its members add to a request", () => {
    const index = fresh();
    addToolsets(index, "vcs", tool("vcs-log"), [VCS], 8000);
    addToolsets(index, "vcs", tool("vcs-file-diff"), [VCS], 3336);
    expect(toolsetsOf(index)[0]?.size).toBe(11336);
  });

  test("a tool listed twice in one group is paid for once", () => {
    const index = fresh();
    addToolsets(index, "vcs", tool("vcs-log"), [VCS, VCS], 4000);
    expect(toolsetsOf(index)[0]?.size).toBe(4000);
  });

  test("a tool's line is its snippet, its first sentence, then its name", () => {
    expect(
      toolLineOf(
        { promptSnippet: "read a file whole", description: "long…" },
        "read",
      ),
    ).toBe("read a file whole");
    expect(
      toolLineOf(
        {
          promptSnippet: "  ",
          description: "Read a file. It is truncated to 2000 lines.",
        },
        "read",
      ),
    ).toBe("Read a file.");
    expect(toolLineOf({}, "symbols-find")).toBe("symbols-find");
  });

  test("a tool's size is its description, its guidelines and its schema", () => {
    const chars = declarationCharsOf({
      description: "read a file",
      promptGuidelines: ["name it exactly"],
      parameters: { type: "object", properties: { path: { type: "string" } } },
    });

    expect(chars).toBe(
      "read a file".length +
        "name it exactly".length +
        JSON.stringify({
          type: "object",
          properties: { path: { type: "string" } },
        }).length,
    );
  });

  test("a tool with no guidelines and no schema is only its description", () => {
    expect(declarationCharsOf({ description: "one line" })).toBe(
      "one line".length,
    );
  });

  test("a tool may stand in more than one group, and each group holds it", () => {
    const index = fresh();
    addToolsets(index, "figures", tool("map-render"), [FIGURES, RECORDS]);
    expect(toolsetToolsOf(index, "figures")).toEqual(["map-render"]);
    expect(toolsetToolsOf(index, "public-records")).toEqual(["map-render"]);
  });

  test("the name is matched as written, so a caller has to spell it once", () => {
    const index = fresh();
    addToolsets(index, "vcs", tool("vcs-log"), [VCS]);

    expect(toolsetToolsOf(index, " vcs ")).toEqual(["vcs-log"]);
  });

  test("one toolset is described once: restating it stops the boot", () => {
    const index = fresh();
    addToolsets(index, "mercadona", tool("mercadona-search"), [
      { name: "food", summary: "a supermarket shelf, priced and labelled" },
    ]);
    expect(() =>
      addToolsets(index, "bonpreu", tool("bonpreu-search"), [
        { name: "food", summary: "a shelf with prices on it" },
      ]),
    ).toThrow(/restated the toolset "food"/);
  });

  test("a toolset named with no summary is refused: that line is the choice", () => {
    const index = fresh();
    expect(() =>
      addToolsets(index, "markets", tool("stock-prices"), [
        { name: "finance", summary: "   " },
      ]),
    ).toThrow(/with no summary/);
  });

  test("a toolset with no name is refused", () => {
    const index = fresh();
    expect(() =>
      addToolsets(index, "markets", tool("stock-prices"), [
        { name: "", summary: "quotes" },
      ]),
    ).toThrow(/with no name/);
  });

  test("the index lists its groups by name, whatever order they registered in", () => {
    const index = fresh();
    addToolsets(index, "vcs", tool("vcs-log"), [VCS]);
    addToolsets(index, "figures", tool("chart-render"), [FIGURES]);
    expect(toolsetsOf(index).map((record) => record.name)).toEqual([
      "figures",
      "vcs",
    ]);
  });
});
