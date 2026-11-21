import { describe, expect, test } from "bun:test";

import {
  coreToolNames,
  sessionActiveTools,
  sessionToolSelection,
} from "./toolSelection";
import { PI_TOOL_NAMES, PI_UNDRAWN_TOOL_NAMES } from "./builtInTools";

const APP_TOOLS = [
  { name: "toolset-list" },

  { name: "ask-user" },
  { name: "duckdb", exposure: "deferred" as const },
  { name: "vcs-log", exposure: "deferred" as const },

  { name: "always-on-reader", exposure: "direct" as const },
];

describe("what the session is told about at start", () => {
  const selection = sessionToolSelection(APP_TOOLS);

  test("a deferred tool is named by nothing, whatever pi does with the rest", () => {
    const named = selection.tools.map((entry) => entry.slice(1));
    for (const tool of APP_TOOLS)
      if (tool.exposure === "deferred") expect(named).not.toContain(tool.name);
  });

  test("every entry is a modifier, so `tools:` stays no allowlist at all", () => {
    for (const entry of selection.tools) {
      expect(entry.startsWith("+")).toBe(true);
      expect(entry).not.toContain("*");
    }
  });

  test("pi's five are named, `codemode` included, since pi registers it inactive", () => {
    const named = selection.tools.map((entry) => entry.slice(1));
    expect(named).toEqual(expect.arrayContaining([...PI_TOOL_NAMES]));
  });

  test("a plugin tool that named no toolset is core, and is named too", () => {
    expect(selection.tools).toContain("+always-on-reader");
  });

  test("the core set is one list mu states, and no deferred tool is in it", () => {
    expect(coreToolNames(APP_TOOLS)).toEqual([
      ...PI_TOOL_NAMES,
      "toolset-list",
      "ask-user",
      "always-on-reader",
    ]);
  });

  test("a deferred tool is not denied by the selection that keeps it out", () => {
    const named = APP_TOOLS.map((tool) => tool.name);
    for (const name of selection.excludeTools)
      expect(named).not.toContain(name);
    expect(selection.excludeTools).toEqual(
      expect.arrayContaining([...PI_UNDRAWN_TOOL_NAMES]),
    );
  });

  test("the selection names no name twice", () => {
    const entries = selection.tools.slice().sort();
    expect(entries).toEqual([...new Set(entries)].sort());
  });
});

describe("the set a new session starts with", () => {
  test("core is in it whatever the new session asked for", () => {
    const active = sessionActiveTools(APP_TOOLS, ["duckdb"]);

    for (const name of [...PI_TOOL_NAMES, "toolset-list", "ask-user"])
      expect(active).toContain(name);
    expect(active).toContain("duckdb");
  });

  test("names are taken trimmed and lower-cased, and never twice", () => {
    const active = sessionActiveTools(APP_TOOLS, [
      " Duckdb ",
      "duckdb",
      "VCS-LOG",
    ]);

    expect(active).toEqual(expect.arrayContaining(["duckdb", "vcs-log"]));
    expect(active.filter((name) => name === "duckdb")).toHaveLength(1);
  });

  test("a name the session does not have is dropped, not passed on", () => {
    const active = sessionActiveTools(APP_TOOLS, ["wallapop-search"]);
    expect(active).not.toContain("wallapop-search");
    expect(active.length).toBe(coreToolNames(APP_TOOLS).length);
  });

  test("an empty list is the core set, which is what a new session asking for nothing means", () => {
    expect(sessionActiveTools(APP_TOOLS, [])).toEqual(coreToolNames(APP_TOOLS));
  });
});
