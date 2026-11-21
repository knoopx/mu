// `help`, in Nushell's shape: rows of name, category, command_type, description
// and params, read off the set the snippet runs in.
import { describe, expect, test } from "vitest";

import { helpCommand } from "./help";
import { callOf, createCommandSet } from "./set";
import { NuError, type NuCommand } from "./api";
import { plainOf, type NuValue } from "../lib/values";

const CARRIED: readonly NuCommand[] = [
  {
    name: "github-file",
    summary: "Read a file's text out of a repository at a ref",
    category: "github",
    kind: "declared",
    params: [
      {
        name: "owner",
        type: "string",
        required: true,
        description: "the owner",
      },
      {
        name: "ref",
        type: "string",
        required: false,
        description: "the revision",
      },
    ],
    guidelines: ["Read one file at a time."],
    run: () => null,
  },
  {
    name: "from json",
    summary: "JSON text as a value",
    category: "formats",
    kind: "built-in",
    run: () => null,
  },
];

const set = createCommandSet();
set.add(...CARRIED, helpCommand);

const asked = (...words: string[]): unknown => {
  const flags = new Map<string, NuValue | boolean>();
  const outcome = helpCommand.run(callOf(null, words, flags, "help", set));
  return plainOf(outcome as NuValue);
};

const find = (word: string): unknown => {
  const flags = new Map<string, NuValue | boolean>([["find", word]]);
  const outcome = helpCommand.run(callOf(null, [], flags, "help", set));
  return plainOf(outcome as NuValue);
};

describe("help commands", () => {
  test("a row states the columns Nushell states", () => {
    const rows = asked("commands") as Record<string, unknown>[];
    expect(Array.isArray(rows)).toBe(true);
    expect(Object.keys(rows[0])).toEqual([
      "name",
      "category",
      "command_type",
      "description",
      "params",
    ]);
  });

  test("a wrapped tool's row carries its own category and parameters", () => {
    const rows = asked("commands") as {
      name: string;
      category: string;
      command_type: string;
      params: { name: string; type: string; required: boolean }[];
    }[];
    const github = rows.find((row) => row.name === "github-file");
    expect(github?.category).toBe("github");
    expect(github?.command_type).toBe("declared");
    expect(github?.params).toEqual([
      {
        name: "owner",
        type: "string",
        required: true,
        description: "the owner",
      },
      {
        name: "ref",
        type: "string",
        required: false,
        description: "the revision",
      },
    ]);
  });

  test("the table is the set once, `help` among it", () => {
    const rows = asked("commands") as { name: string }[];
    expect(rows.map((row) => row.name)).toEqual([...set.names()]);
    expect(new Set(rows.map((row) => row.name)).size).toBe(set.names().length);
  });

  test("`help --find <word>` answers the rows a word reaches", () => {
    const rows = find("json") as { name: string }[];
    expect(rows.map((row) => row.name)).toEqual(["from json"]);
  });

  test("`help --find <word>` reaches a parameter name too", () => {
    const rows = find("owner") as { name: string }[];
    expect(rows.map((row) => row.name)).toEqual(["github-file"]);
  });
});

describe("help <name>", () => {
  test("one row, the same columns", () => {
    const one = asked("github-file") as unknown as {
      name: string;
      description: string;
      params: unknown[];
    };
    expect(one.name).toBe("github-file");
    expect(one.description).toBe(
      "Read a file's text out of a repository at a ref",
    );
    expect(one.params).toHaveLength(2);
  });

  test("a two-word command name is found as the name", () => {
    const one = asked("from", "json") as unknown as {
      name: string;
      category: string;
    };
    expect(one.name).toBe("from json");
    expect(one.category).toBe("formats");
  });

  test("a name with no command says what this place holds", () => {
    expect(() => asked("definitely-not-a-command")).toThrow(NuError);
    try {
      asked("definitely-not-a-command");
    } catch (error) {
      expect((error as NuError).message).toContain("no aliases or modules");
      expect((error as NuError).hint).toContain("help commands");
    }
  });
});

describe("help itself", () => {
  test("a bare help answers the usage and its subcommands", () => {
    const guide = asked() as unknown as {
      usage: string;
      subcommands: { name: string }[];
    };
    // The usage line states the shape of the call, braces and all: it names
    // `commands` and `--find`, not a literal `help commands`.
    expect(guide.usage).toContain("help {commands | <name>}");
    expect(guide.subcommands.map((sub) => sub.name)).toContain(
      "help --find <word>",
    );
  });

  test("`help help` answers the same list, and nothing else", () => {
    const subs = asked("help") as unknown as {
      name: string;
      description: string;
    }[];
    expect(subs.map((sub) => sub.name)).toContain("help <name>");
    expect(subs[0].description).not.toBe("");
  });

  test("a second built-in of the same name is refused, not stacked", () => {
    expect(() => set.add(helpCommand)).toThrow(/share the name help/);
  });
});

describe("what a command says beside itself", () => {
  test("`help <name>` answers the advice the plugin states", () => {
    const one = asked("github-file") as unknown as { guidance: string[] };

    expect(one.guidance).toEqual(["Read one file at a time."]);
  });

  test("the table answers the plain row: no advice column", () => {
    const rows = asked("commands") as Record<string, unknown>[];
    const github = rows.find((row) => row.name === "github-file");

    expect(github).not.toBeUndefined();
    expect(github).not.toHaveProperty("guidance");
  });
});
