import { describe, expect, test } from "bun:test";

import { indexLineOf, listOf } from "./list";
import { listAnswerOf } from "./answer";
import { MAX_TOOLSET_TOOLS, MAX_TOOLSETS } from "../constants";
import type { ToolsetRecord, ToolsetSource } from "../types";

const RECORDS: ToolsetRecord[] = [
  {
    name: "vcs",
    summary: "the jj working copy: history, diffs, conflicts, splits",
    tools: [
      { name: "vcs-log", summary: "read the change log" },
      {
        name: "vcs-file-diff",
        summary: "diff one file against the working copy",
      },
    ],
    size: 11336,
  },
  {
    name: "food",
    summary: "a supermarket shelf, priced and labelled",
    tools: [
      { name: "mercadona-search", summary: "search Mercadona's shelf" },
      { name: "bonpreu-search", summary: "search Bonpreu's shelf" },
      { name: "esclat-catalogue", summary: "read the Esclat catalogue" },
    ],
    size: 3185,
  },
];

const sessionOf = (active: string[]): ToolsetSource => ({
  toolsets: () => [...RECORDS],
  active: () => [...active],
});

const wideBuildOf = (count: number): ToolsetSource => ({
  toolsets: () =>
    Array.from({ length: count }, (_, at) => ({
      name: `group-${String(at)}`,
      summary: `the ${String(at)}th group`,
      tools: [
        {
          name: `tool-${String(at)}-a`,
          summary: `the a tool of ${String(at)}`,
        },
        {
          name: `tool-${String(at)}-b`,
          summary: `the b tool of ${String(at)}`,
        },
      ],
      size: 100,
    })),
  active: () => [],
});

describe("toolset-list", () => {
  test("the index counts the groups and says how many are open", () => {
    const figure = listOf(sessionOf(["read", "bash"]));
    expect(figure.status).toBe("ok");
    expect(figure.total).toBe(2);
    expect(figure.loaded).toBe(0);
    expect(figure.rows.map((row) => row.state)).toEqual([
      "deferred",
      "deferred",
    ]);
  });

  test("a group whose every tool is declared reads as loaded, a part of one as partial", () => {
    const figure = listOf(
      sessionOf(["vcs-log", "vcs-file-diff", "mercadona-search"]),
    );
    const byName = new Map(figure.rows.map((row) => [row.name, row.state]));
    expect(byName.get("vcs")).toBe("loaded");
    expect(byName.get("food")).toBe("partial");
    expect(figure.loaded).toBe(1);
  });

  test("the groups come back by name, whatever order they registered in", () => {
    expect(listOf(sessionOf([])).rows.map((row) => row.name)).toEqual([
      "food",
      "vcs",
    ]);
  });

  test("the answer lists every tool of every group, with the line it is listed by", () => {
    const text = listAnswerOf(listOf(sessionOf([])));
    expect(text).toContain("a supermarket shelf");
    expect(text).toContain("mercadona-search — search Mercadona's shelf");
    expect(text).toContain(
      "vcs-file-diff — diff one file against the working copy",
    );
  });

  test("the answer prints a group's size, which is what a request pays for it", () => {
    const text = listAnswerOf(listOf(sessionOf([])));
    expect(text).toContain("2.8k tok");
    expect(text).toContain("796 tok");
  });

  test("an open group says so on its line; a deferred one says nothing", () => {
    const open = listAnswerOf(listOf(sessionOf(["vcs-log", "vcs-file-diff"])));
    expect(open).toContain(
      "vcs — the jj working copy: history, diffs, conflicts, splits · 2 tools · 2.8k tok · loaded",
    );
    const none = listAnswerOf(listOf(sessionOf([])));
    expect(none).toContain(
      "vcs — the jj working copy: history, diffs, conflicts, splits · 2 tools · 2.8k tok",
    );
    expect(none).not.toContain("partly loaded");
    expect(none).not.toContain("2.8k tok · loaded");
  });

  test("a build wider than the bound counts what it left out, group and tool", () => {
    const figure = listOf(wideBuildOf(MAX_TOOLSETS + 3));
    expect(figure.rows.length).toBe(MAX_TOOLSETS);
    expect(figure.cut).toBe(3);
    expect(listAnswerOf(figure)).not.toContain("more toolsets");

    const wide: ToolsetSource = {
      toolsets: () => [
        {
          name: "wide",
          summary: "a group wider than the answer",
          tools: Array.from({ length: MAX_TOOLSET_TOOLS + 5 }, (_, at) => ({
            name: `tool-${String(at)}`,
            summary: `the ${String(at)}th tool`,
          })),
          size: 100,
        },
      ],
      active: () => [],
    };
    const figure2 = listOf(wide);
    expect(figure2.toolsCut).toBe(5);
    expect(listAnswerOf(figure2)).not.toContain("more tools not shown");
    expect(listAnswerOf(figure2)).not.toContain("tool lines not shown");
  });

  test("a build with no toolsets says so instead of drawing an empty list", () => {
    const source: ToolsetSource = {
      toolsets: () => [],
      active: () => ["read"],
    };
    expect(listOf(source).status).toBe("none");
    expect(listAnswerOf(listOf(source))).toContain("core");
  });
});

describe("the index the door carries in its own description", () => {
  test("every group is listed with its line, its count, and whether it is open", () => {
    const line = indexLineOf(sessionOf(["vcs-log", "vcs-file-diff"]));
    expect(line).toContain("2 groups, 1 loaded");
    expect(line).toContain("vcs (2 tools, loaded)");
    expect(line).toContain("food (3 tools): a supermarket shelf");
    expect(line).toContain("toolset-list");
  });

  test("the description index stays group lines: the tool names cost the call, not the request", () => {
    const line = indexLineOf(sessionOf([]));
    expect(line).not.toContain("mercadona-search");
    expect(line).not.toContain("vcs-log");
  });

  test("a build with no toolsets says that, rather than listing nothing", () => {
    const source: ToolsetSource = { toolsets: () => [], active: () => [] };
    expect(indexLineOf(source)).toContain("No toolsets");
  });
});
