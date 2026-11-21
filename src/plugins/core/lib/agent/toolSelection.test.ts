import { describe, expect, test } from "vitest";

import {
  coreToolNames,
  sessionActiveTools,
  sessionToolSelection,
} from "./toolSelection";
import { PI_REFUSED_TOOL_NAMES, PI_TOOL_NAMES } from "./builtInTools";

// One name is declared to the model: `nu`, the interpreter. Everything else the app
// can do is a command inside it, and a command is not named to the model at all —
// it is run. `RUNNABLE` is the whole set the app can carry a call for, declared or
// not, which is what a session naming a command itself reads against.
const DECLARED = ["nu"];

const RUNNABLE = ["nu", "ask-user", "duckdb", "vcs-log"];

describe("what the session is told about at start", () => {
  const selection = sessionToolSelection(DECLARED);

  test("a command the app declares is named to the model by nothing", () => {
    const named = selection.tools.map((entry) => entry.slice(1));
    for (const name of RUNNABLE)
      if (!DECLARED.includes(name)) expect(named).not.toContain(name);
  });

  test("every entry is a modifier, so `tools:` stays no allowlist at all", () => {
    for (const entry of selection.tools) {
      expect(entry.startsWith("+")).toBe(true);
      expect(entry).not.toContain("*");
    }
  });

  test("pi names no tool of its own, and every pi tool is refused by name", () => {
    const named = selection.tools.map((entry) => entry.slice(1));
    expect(PI_TOOL_NAMES).toEqual([]);
    expect(named).toEqual(["nu"]);
    for (const name of [
      "read",
      "edit",
      "write",
      "grep",
      "find",
      "ls",
      "bash",
      "codemode",
      "powershell",
    ])
      expect(selection.excludeTools).toContain(name);
  });

  test("the declared set is the one door, and the app states it once", () => {
    expect(DECLARED).toEqual(["nu"]);
    expect(selection.tools).toEqual(["+nu"]);
  });

  test("the core set is what is declared, and no command is in it", () => {
    expect(coreToolNames(DECLARED)).toEqual([...PI_TOOL_NAMES, "nu"]);
  });

  test("a refused tool is denied by name, and by nothing else", () => {
    const named = RUNNABLE.map((name) => name);
    for (const name of selection.excludeTools)
      expect(named).not.toContain(name);
    expect(selection.excludeTools).toEqual(
      expect.arrayContaining([...PI_REFUSED_TOOL_NAMES]),
    );
  });

  test("the selection names no name twice", () => {
    const entries = selection.tools.slice().sort();
    expect(entries).toEqual([...new Set(entries)].sort());
  });
});

describe("the set a new session starts with", () => {
  test("what is declared is in it whatever the new session asked for", () => {
    const active = sessionActiveTools(DECLARED, RUNNABLE, ["duckdb"]);

    for (const name of [...PI_TOOL_NAMES, "nu"]) expect(active).toContain(name);
    expect(active).toContain("duckdb");
  });

  test("a line asked for by a refused pi tool's name is dropped", () => {
    const active = sessionActiveTools(DECLARED, RUNNABLE, [
      "bash",
      "codemode",
      "read",
      "write",
      "ls",
    ]);

    for (const name of PI_REFUSED_TOOL_NAMES)
      expect(active).not.toContain(name);
  });

  test("names are taken trimmed and lower-cased, and never twice", () => {
    const active = sessionActiveTools(DECLARED, RUNNABLE, [
      " Duckdb ",
      "duckdb",
      "VCS-LOG",
    ]);

    expect(active).toEqual(expect.arrayContaining(["duckdb", "vcs-log"]));
    expect(active.filter((name) => name === "duckdb")).toHaveLength(1);
  });

  test("a name the app cannot run is dropped, not passed on", () => {
    const active = sessionActiveTools(DECLARED, RUNNABLE, ["wallapop-search"]);
    expect(active).not.toContain("wallapop-search");
    expect(active.length).toBe(coreToolNames(DECLARED).length);
  });

  test("an empty list is what is declared, which is what a session asking for nothing means", () => {
    expect(sessionActiveTools(DECLARED, RUNNABLE, [])).toEqual(
      coreToolNames(DECLARED),
    );
  });
});
