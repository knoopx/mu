// The two promises the plugin is built on: the environment is empty, and a
// custom command can be put into it.
import { describe, expect, test } from "vitest";

import {
  builtInNames,
  commandsForSnippet,
  registerCommands,
  sourceOf,
} from "./environment";
import { runScript } from "../lib/eval";
import { parseNu } from "../lib/grammar";
import { createCommandSet } from "./set";
import type { NuCommand } from "./api";
import { listOf, plainOf, recordOf } from "../lib/values";

async function outcome(snippet: string, extra?: readonly NuCommand[]) {
  const { tree } = await parseNu(snippet);
  return runScript(tree, {
    commands: commandsForSnippet(
      extra === undefined ? undefined : [sourceOf(extra)],
    ),
    maxSteps: 20_000,
    maxItems: 2_000,
  });
}

async function refused(
  snippet: string,
  extra?: readonly NuCommand[],
): Promise<string> {
  try {
    const { value } = await outcome(snippet, extra);
    return `ran, and answered ${JSON.stringify(plainOf(value))}`;
  } catch (error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
}

const fixture: NuCommand = {
  name: "fixture",
  summary: "a two-row table, standing in for a tool's answer",
  run: () =>
    listOf([
      recordOf([
        ["name", "app.tsx"],
        ["size", 1200],
      ]),
      recordOf([
        ["name", "README.md"],
        ["size", 640],
      ]),
    ]),
};

/** One snippet's refusal, run against a set nothing registered. */
async function refusedAlone(snippet: string): Promise<string> {
  try {
    const { tree } = await parseNu(snippet);
    const { value } = await runScript(tree, {
      commands: createCommandSet(),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    return `ran, and answered ${JSON.stringify(plainOf(value))}`;
  } catch (error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe("the environment is empty", () => {
  test("the library hands out an empty set", () => {
    // Where an environment starts: no names at all. What a snippet runs against
    // is this plus whatever something registered.
    expect(createCommandSet().names()).toEqual([]);
  });

  test("an environment nothing registered answers no name at all", async () => {
    // This is the library's own promise, not a policy: the set starts empty, and
    // every name below is refused because this file registered nothing.
    // `register.tsx` is what makes commands exist — including the file ones — and
    // what is not registered stays a name that resolves to nothing, refused by
    // name rather than blocked.
    for (const snippet of [
      "ls",
      "open x.json",
      "save out.txt",
      "http get https://x",
      "sys",
    ])
      expect(await refusedAlone(snippet)).toContain("no command named");
  });

  test("a name nothing registered is refused by name", async () => {
    expect(await refused("no-such-command 3")).toContain("no command named");
  });

  test("a caret is refused as a process, not as an unknown name", async () => {
    expect(await refused("^ls -la /")).toContain(
      "external commands are not available",
    );
  });

  test("there is no $env and no $nu", async () => {
    expect(await refused("$env.PWD")).toContain("no $env");
    expect(await refused("$nu.current-exe")).toContain("no $nu");
  });
});

describe("a custom command is the only way in", () => {
  test("a command passed to one run resolves for that run", async () => {
    const counted: NuCommand = {
      name: "probe-rows",
      summary: "how many rows arrived",
      run: (call) => {
        const rows = plainOf(call.input);
        return Array.isArray(rows) ? rows.length : 1;
      },
    };
    const { tree } = await parseNu("fixture | probe-rows");
    const { value } = await runScript(tree, {
      commands: commandsForSnippet([sourceOf([fixture, counted])]),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    expect(value).toBe(2);
  });

  test("a custom command is not there for the next run", async () => {
    expect(await refused("fixture | describe")).toContain("no command named");
  });

  test("registerCommands makes a built-in, and it is visible afterwards", async () => {
    registerCommands({
      name: "probe-shout",
      summary: "one word upcased",
      run: (call) => String(call.at(0, "a word")).toUpperCase(),
    });

    expect(builtInNames()).toContain("probe-shout");
    const { tree } = await parseNu('probe-shout "hello"');
    const { value } = await runScript(tree, {
      commands: commandsForSnippet(),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    expect(value).toBe("HELLO");
  });

  test("a missing name is refused the same way once something is a built-in", async () => {
    expect(await refused("probe-other 1")).toContain("no command named");
  });

  test("a def in the snippet is a command for that snippet only", async () => {
    const { tree } = await parseNu("def twice [n: int] { $n * 2 }; twice 21");
    const { value } = await runScript(tree, {
      commands: commandsForSnippet(),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    expect(value).toBe(42);
    expect(await refused("twice 3")).toContain("no command named");
  });

  test("a def cannot take a built-in command's name", async () => {
    // `probe-shout` became a built-in in the test above, so this is the
    // environment's own answer, not a pair the test arranged.
    expect(await refused("def probe-shout [] { 1 }")).toContain(
      "already a command",
    );
  });
});
