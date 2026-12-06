// The tools half's source of commands: what a tool becomes when a snippet can
// name it, and where the two APIs meet.
import { describe, expect, test } from "vitest";

import { commandsForSnippet, sourceOf } from "../commands/environment";
import { FORMAT_COMMANDS } from "../commands/formats";
import { SHAPING_COMMANDS } from "../commands/shaping";
import { runScript } from "../lib/eval";
import { parseNu } from "../lib/grammar";
import { declareOwner } from "./ownership";
import { toolSource } from "./toolSource";
import type { ToolSession } from "./session";

type Asked = { name: string; args: unknown }[];

// What the session hands a tool: its tools, who they belong to, and its own way
// to run one.
function session(
  asked: Asked,
  answer = (
    _name: string,
  ): { text: string; details?: unknown; isError?: boolean } => ({
    text: '[{"name":"app.tsx","size":12}]',
  }),
): ToolSession {
  return {
    owner: (name) => (name.includes("-") ? name.split("-")[0] : "mu"),
    tools: [
      {
        name: "github-file",
        label: "Read a file from GitHub",
        description:
          "Reads one file of a GitHub repository and answers with its whole text, base64 or raw. It does not change anything.",
        promptSnippet: "Read a file's text out of a GitHub repository at a ref",
        parameters: {
          properties: {
            owner: { type: "string", description: "the account" },
            repo: { type: "string", description: "the repository" },
            path: { type: "string", description: "the file" },
            ref: { type: "string", description: "a revision" },
          },
          required: ["owner", "repo", "path"],
        },
      },
      {
        name: "vcs-log",
        label: "List changes",
        description: "Lists the changes in this folder's stack.",
        parameters: {
          properties: { limit: { type: "int" }, rev: {} },
          required: [],
        },
      },
      {
        name: "file-write",
        label: "Write a file",
        description:
          "Writes a file. The app declares it, so a snippet can ask it.",
        parameters: {
          properties: { path: {}, content: {} },
          required: ["path"],
        },
      },
      // The interpreter is no command of itself, and the names core refuses a
      // session are refused a snippet too.
      { name: "nu", description: "Runs the snippet." },
      { name: "bash", description: "Runs a shell line." },
      { name: "read", description: "Reads a file." },
    ],
    execute: async (name, args) => {
      asked.push({ name, args });
      const { text, details, isError } = answer(name);
      return {
        result: { content: [{ type: "text", text }], details },
        isError: isError === true,
      };
    },
  };
}

async function outcome(snippet: string, asSession: ToolSession) {
  const { tree } = await parseNu(snippet);
  return runScript(tree, {
    // A snippet that shapes a tool's answer needs the shaping half too: in the app,
    // `plugin.tsx` makes those commands built-ins, and this run stands in for that
    // line so `from json` and `get` are there beside the wrapped tool.
    commands: commandsForSnippet([
      toolSource(asSession),
      sourceOf([...SHAPING_COMMANDS, ...FORMAT_COMMANDS]),
    ]),
    maxSteps: 20_000,
    maxItems: 2_000,
  });
}

// What the host answers beside a command: the advice the plugin that owns it
// states with it. A callable tool carries what a call needs and nothing else,
// so the words are read from the registration, and `help <name>` answers them.
declareOwner({
  owner: (name: string) => (name.includes("-") ? name.split("-")[0] : "mu"),
  guidelines: (name: string) =>
    name === "github-file" ? ["Read one file at a time."] : [],
} as never);

describe("a declared command as a command", () => {
  test("every command the app declares, and none of the names it refuses", () => {
    const names = toolSource(session([]))
      .commands()
      .map((command) => command.name);
    expect(names).toEqual(["github-file", "vcs-log", "file-write"]);
    expect(names).not.toContain("nu");
    expect(names).not.toContain("bash");
    expect(names).not.toContain("read");
  });

  test("a command keeps the tool's own line, its own parameters, its plugin's name", () => {
    const command = toolSource(session([]))
      .commands()
      .find((candidate) => candidate.name === "github-file");
    expect(command?.summary).toBe(
      "Read a file's text out of a GitHub repository at a ref",
    );
    expect(command?.category).toBe("github");
    expect(command?.kind).toBe("declared");
    expect(command?.params?.[0]).toEqual({
      name: "owner",
      type: "string",
      required: true,
      description: "the account",
    });
  });

  test("a tool with no one-line form gets one clause of its description", () => {
    const command = toolSource(session([]))
      .commands()
      .find((candidate) => candidate.name === "vcs-log");
    expect(command?.summary).toBe("Lists the changes in this folder's stack.");
    expect(command?.params?.[0]).toEqual({
      name: "limit",
      type: "int",
      required: false,
      description: "",
    });
  });

  test("words fill the tool's own required parameters, in its order", async () => {
    const asked: Asked = [];
    await outcome("github-file mu pi src/main.ts", session(asked));
    expect(asked[0]).toEqual({
      name: "github-file",
      args: { owner: "mu", repo: "pi", path: "src/main.ts" },
    });
  });

  test("flags name the parameters they match", async () => {
    const asked: Asked = [];
    await outcome("vcs-log --limit 3 --rev @-", session(asked));
    expect(asked[0].args).toEqual({ limit: 3, rev: "@-" });
  });

  test("an answer under `result` is read, and JSON is shaped by the pipeline", async () => {
    const { value } = await outcome(
      "github-file mu pi list.json | from json | get 0 | get name",
      session([]),
    );
    expect(value).toBe("app.tsx");
  });

  test("a tool's structured answer crosses the pipe as the value it declares", async () => {
    const asSession = session([], () => ({
      text: "change commit description\nqyqxosus 55f9b9a1f4 split",
      details: {
        commit_count: 1,
        rows: [
          { change: "qyqxosus", commit: "55f9b9a1f4", description: "split" },
        ],
      },
    }));
    const row = await outcome(
      "vcs-log | get rows | get 0 | get change",
      asSession,
    );
    expect(row.value).toBe("qyqxosus");
    const count = await outcome("vcs-log | get commit_count", asSession);
    expect(count.value).toBe(1);
  });

  test("a structured answer that is a list crosses as a list", async () => {
    const asSession = session([], () => ({
      text: "rows drawn as words",
      details: [{ id: 1 }, { id: 2 }],
    }));
    const { value } = await outcome("vcs-log | length", asSession);
    expect(value).toBe(2);
  });

  test("a refusal refuses even beside a structured answer", async () => {
    const asSession = session([], () => ({
      text: "404: repo not found",
      details: { status: "failed", error: "404: repo not found" },
      isError: true,
    }));
    const failure = await outcome(
      "github-file mu nope README.md",
      asSession,
    ).then(
      () => "it ran",
      (cause: unknown) => String(cause),
    );
    expect(failure).toContain("github-file refused");
    expect(failure).toContain("404: repo not found");
  });

  test("an answer that is not JSON stays text", async () => {
    const asSession = session([], () => ({ text: "no changes here" }));
    const { value } = await outcome("vcs-log", asSession);
    expect(value).toBe("no changes here");
  });

  test("a refusal is a refusal, with the tool's first line as the reason", async () => {
    const asSession = session([], () => ({
      text: "404: repo not found\ncheck the name",
      isError: true,
    }));
    const failure = await outcome(
      "github-file mu nope README.md",
      asSession,
    ).then(
      () => "it ran",
      (cause: unknown) => String(cause),
    );
    expect(failure).toContain("github-file refused");
    expect(failure).toContain("404: repo not found");
  });

  test("a refused name is no command, and a declared one is", async () => {
    for (const snippet of ["read x.txt hi", "bash ls", "nu ls"]) {
      const failure = await outcome(snippet, session([])).then(
        () => `${snippet} ran`,
        (cause: unknown) => String(cause),
      );
      expect(failure).toContain("no command named");
    }

    const asked: Asked = [];
    await outcome("file-write x.txt hi", session(asked));
    expect(asked[0]?.name).toBe("file-write");
  });

  test("a name the session has no tool for is no command either", async () => {
    const failure = await outcome("memory-search x", session([])).then(
      () => "it ran",
      (cause: unknown) => String(cause),
    );
    expect(failure).toContain('no command named "memory-search"');
  });
});

describe("what a plugin states beside its command", () => {
  test("the advice rides with the command, where help can answer it", () => {
    const command = toolSource(session([]))
      .commands()
      .find((candidate) => candidate.name === "github-file");

    expect(command?.guidelines).toEqual(["Read one file at a time."]);
  });

  test("a command whose plugin states nothing carries nothing", () => {
    const command = toolSource(session([]))
      .commands()
      .find((candidate) => candidate.name === "vcs-log");

    expect(command?.guidelines).toEqual([]);
  });
});
