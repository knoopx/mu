import { fakeDisk } from "../../../../../test/disk";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type {
  ExtensionAPI,
  ToolResultEvent,
} from "@earendil-works/pi-coding-agent";

import { checksExtension, withChecks } from "./hook";
import { checkSwitches } from "./switches";
import type { CheckSources, Formatter, Linter } from "./types";
import { writesAFile } from "./written";

const CWD = "/project";

const writeEvent = (
  path: string,
  options: { isError?: boolean } = {},
): ToolResultEvent => ({
  type: "tool_result",
  toolCallId: "call-1",
  toolName: "write",
  input: { path, content: "export const x = 1;" },
  content: [{ type: "text", text: `Updated ${path}` }],
  isError: options.isError ?? false,
  details: undefined,
});

const editEvent = (path: string, paths: string[]): ToolResultEvent => ({
  type: "tool_result",
  toolCallId: "call-2",
  toolName: "edit",
  input: { path, edits: [{ oldText: "a", newText: "b" }] },
  content: [{ type: "text", text: "Edited 1 file" }],
  isError: false,
  details: { paths },
});

const readEvent = (path: string): ToolResultEvent => ({
  type: "tool_result",
  toolCallId: "call-3",
  toolName: "read",
  input: { path },
  content: [{ type: "text", text: "1 export const x = 1;" }],
  isError: false,
  details: undefined,
});

const formatterOf = (asked: string[], touched: string[][]): Formatter => ({
  id: "write-files",
  handles: (path) => path.endsWith(".ts"),
  format: async (files) => {
    asked.push("format");
    touched.push([...files]);
  },
});

const linterOf = (
  asked: string[],
  touched: string[][],
  report: string | null,
): Linter => ({
  id: "find-types",
  handles: (path) => path.endsWith(".ts"),
  lint: async (files) => {
    asked.push("lint");
    touched.push([...files]);
    return report;
  },
});

const harness = (options: { report?: string | null } = {}) => {
  const asked: string[] = [];
  const touched: string[][] = [];

  const sources: CheckSources = {
    formatters: [formatterOf(asked, touched)],
    linters: [linterOf(asked, touched, options.report ?? null)],
  };

  return { asked, touched, sources };
};

type Handler = (event: any, ctx: any) => unknown;

function load(sources: CheckSources): Map<string, Handler> {
  const handlers = new Map<string, Handler>();
  const pi = {
    on: (event: string, handler: Handler) => {
      handlers.set(event, handler);
      return () => handlers.delete(event);
    },
  } as unknown as ExtensionAPI;

  checksExtension(() => sources)(pi);
  return handlers;
}

const settingsHolding = (body: Record<string, unknown>): void => {
  const dir = join(process.env["XDG_CONFIG_HOME"] ?? tmpdir(), "mu");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "settings.json"), JSON.stringify(body), "utf8");
};

describe("which calls the checks run on", () => {
  test("only the two tools that put a file on disk", () => {
    expect(writesAFile("write")).toBe(true);
    expect(writesAFile("edit")).toBe(true);
    expect(writesAFile("read")).toBe(false);
    expect(writesAFile("bash")).toBe(false);
    expect(writesAFile("skills-read")).toBe(false);
  });

  test("a read's result passes through untouched", async () => {
    const { asked, sources } = harness({ report: "src/x.ts:1: error" });

    expect(
      await withChecks(readEvent("src/x.ts"), CWD, sources),
    ).toBeUndefined();
    expect(asked).toEqual([]);
  });

  test("a write that failed is not checked", async () => {
    const { asked, sources } = harness({ report: "src/x.ts:1: error" });

    expect(
      await withChecks(writeEvent("src/x.ts", { isError: true }), CWD, sources),
    ).toBeUndefined();
    expect(asked).toEqual([]);
  });

  test("a clean project starts the format and the lint and leaves the result alone", async () => {
    const { asked, sources } = harness();

    expect(
      await withChecks(writeEvent("src/x.ts"), CWD, sources),
    ).toBeUndefined();
    expect(asked).toEqual(["format", "lint"]);
  });

  test("a write of a file no check handles starts nothing", async () => {
    const { asked, sources } = harness();

    expect(
      await withChecks(writeEvent("notes/readme.md"), CWD, sources),
    ).toBeUndefined();
    expect(asked).toEqual([]);
  });

  test("a check that throws says nothing and leaves the write alone", async () => {
    const sources: CheckSources = {
      formatters: [
        {
          id: "boom",
          handles: () => true,
          format: () => Promise.reject(new Error("formatter broke")),
        },
      ],
      linters: [
        {
          id: "crash",
          handles: () => true,
          lint: () => Promise.reject(new Error("linter broke")),
        },
      ],
    };

    expect(
      await withChecks(writeEvent("src/x.ts"), CWD, sources),
    ).toBeUndefined();
  });
});

describe("what reaches the conversation", () => {
  test("the format runs first, and the checks get the paths the call named", async () => {
    const { asked, touched, sources } = harness({
      report: "src/x.ts(1,14): error TS2304: Cannot find name 'y'.",
    });

    await withChecks(writeEvent("src/x.ts"), CWD, sources);

    expect(asked).toEqual(["format", "lint"]);
    expect(touched).toEqual([["/project/src/x.ts"], ["/project/src/x.ts"]]);
  });

  test("the linter's report is appended to the call's own answer", async () => {
    const report = "src/x.ts(1,14): error TS2304: Cannot find name 'y'.";
    const { sources } = harness({ report });

    const result = await withChecks(writeEvent("src/x.ts"), CWD, sources);

    const texts = (result?.content ?? [])
      .filter((part) => part.type === "text")
      .map((part) => part.text);
    expect(texts).toEqual(["Updated src/x.ts", report]);
  });

  test("a checker's finding does not become the call's own failure", async () => {
    const { sources } = harness({
      report: "src/x.ts(1,14): error TS2304: Cannot find name 'y'.",
    });

    const result = await withChecks(writeEvent("src/x.ts"), CWD, sources);

    expect(result?.isError).toBeUndefined();
  });

  test("the findings travel in the call's details, in the shape the log draws", async () => {
    const { sources } = harness({
      report: "src/x.ts(1,14): error TS2304: Cannot find name 'y'.",
    });

    const result = await withChecks(writeEvent("src/x.ts"), CWD, sources);
    const details = result?.details as { diagnostics: unknown[] };

    expect(details.diagnostics).toEqual([
      {
        file: "src/x.ts",
        line: 1,
        column: 14,
        endColumn: 0,
        place: "src/x.ts:1:14",
        code: "TS2304",
        severity: "error",
        message: "Cannot find name 'y'.",
      },
    ]);
  });

  test("the call's own details ride along with the findings", async () => {
    const { sources } = harness({
      report: "src/x.ts(1,14): error TS2304: Cannot find name 'y'.",
    });

    const result = await withChecks(
      editEvent("src/x.ts", ["src/x.ts"]),
      CWD,
      sources,
    );

    expect(result?.details).toMatchObject({
      paths: ["src/x.ts"],
      diagnostics: [{ file: "src/x.ts", line: 1, column: 14 }],
    });
  });

  test("an edit that touched several files reaches both checks once", async () => {
    const { asked, touched, sources } = harness({ report: "a break" });

    await withChecks(
      editEvent("src/x.ts", ["src/x.ts", "src/y.ts"]),
      CWD,
      sources,
    );

    expect(asked).toEqual(["format", "lint"]);
    expect(touched[0]).toEqual(["/project/src/x.ts", "/project/src/y.ts"]);
  });

  test("two linters' reports reach the answer one after the other", async () => {
    const sources: CheckSources = {
      formatters: [],
      linters: [
        linterOf([], [], "first break"),
        linterOf([], [], "second break"),
      ],
    };

    const result = await withChecks(writeEvent("src/x.ts"), CWD, sources);

    const texts = (result?.content ?? [])
      .filter((part) => part.type === "text")
      .map((part) => part.text);
    expect(texts[1]).toBe("first break\n\nsecond break");
  });
});

describe("the switches a start reads from the settings file", () => {
  const hold = new Map<string, string | undefined>();

  const put = (key: string, value: string | undefined): void => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };

  beforeEach(() => {
    hold.set("HOME", process.env.HOME);
    hold.set("XDG_CONFIG_HOME", process.env.XDG_CONFIG_HOME);
    const home = fakeDisk.folder("mu-checks-home");
    put("HOME", home);
    put("XDG_CONFIG_HOME", join(home, "config"));
    checkSwitches.format = false;
    checkSwitches.lint = false;
  });

  afterEach(() => {
    put("HOME", hold.get("HOME"));
    put("XDG_CONFIG_HOME", hold.get("XDG_CONFIG_HOME"));
    checkSwitches.format = false;
    checkSwitches.lint = false;
  });

  const startIn = (settings: Record<string, unknown>): void => {
    settingsHolding(settings);
    load({ formatters: [], linters: [] }).get("session_start")?.(
      { type: "session_start" },
      { cwd: CWD },
    );
  };

  test("the file naming both switches leaves them both on", () => {
    startIn({ autoFormat: true, autoLint: true });
    expect(checkSwitches.format).toBe(true);
    expect(checkSwitches.lint).toBe(true);
  });

  test("the file naming no switch leaves both checks off", () => {
    startIn({});
    expect(checkSwitches.format).toBe(false);
    expect(checkSwitches.lint).toBe(false);
  });

  test("a folder copy of the file answers no switch", () => {
    const folder = fakeDisk.folder("mu-checks-folder");
    mkdirSync(join(folder, ".mu"), { recursive: true });
    writeFileSync(
      join(folder, ".mu", "settings.json"),
      JSON.stringify({ autoFormat: true, autoLint: true }),
      "utf8",
    );

    load({ formatters: [], linters: [] }).get("session_start")?.(
      { type: "session_start" },
      { cwd: folder },
    );

    expect(checkSwitches.format).toBe(false);
    expect(checkSwitches.lint).toBe(false);
  });
});
