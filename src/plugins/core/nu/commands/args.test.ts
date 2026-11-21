// `argsFor`: the pipeline's words become the argument bag a command stated.
import { describe, expect, test } from "vitest";

import { argsFor, textAnswer } from "./args";
import { callOf } from "./set";
import { NuError, type NuParam } from "./api";
import type { NuValue } from "../lib/values";

const PARAMS: readonly NuParam[] = [
  { name: "owner", type: "string", required: true, description: "the account" },
  {
    name: "repo",
    type: "string",
    required: true,
    description: "the repository",
  },
  { name: "path", type: "string", required: true, description: "the file" },
  { name: "ref", type: "string", required: false, description: "a revision" },
];

const words = (...positional: unknown[]) =>
  callOf(null, positional as never[], new Map(), "github-file");

const withFlags = (
  flags: [string, NuValue | boolean][],
  ...positional: unknown[]
) => callOf(null, positional as never[], new Map(flags), "github-file");

// A refusal as the snippet reads it: the tool answers with the message and the hint
// it carries, so a test that asks what a refusal says asks both.
const why = (cause: unknown): string =>
  cause instanceof NuError
    ? `${cause.message}${cause.hint === undefined ? "" : ` — ${cause.hint}`}`
    : String(cause);

describe("the words a command is given", () => {
  test("a bare word fills the required parameters, in the stated order", () => {
    expect(
      argsFor("github-file", PARAMS, words("mu", "pi", "src/main.ts")),
    ).toEqual({ owner: "mu", repo: "pi", path: "src/main.ts" });
  });

  test("a flag names the parameter it matches", () => {
    expect(
      argsFor(
        "github-file",
        PARAMS,
        withFlags([["ref", "@-"]], "mu", "pi", "x"),
      ),
    ).toEqual({ ref: "@-", owner: "mu", repo: "pi", path: "x" });
  });

  test("a bool flag is a bool, and a word is its value", () => {
    const fresh = callOf(
      null,
      [],
      new Map<string, NuValue | boolean>([
        ["refresh", true],
        ["limit", 3],
      ]),
      "vcs-log",
    );
    expect(argsFor("vcs-log", [], fresh)).toEqual({ refresh: true, limit: 3 });
  });

  test("a word more than the command has parameters left is refused, not dropped", () => {
    const failure = (() => {
      try {
        argsFor("github-file", PARAMS, words("a", "b", "c", "d", "e"));
        return "it filled them";
      } catch (cause) {
        return why(cause);
      }
    })();
    expect(failure).toContain("too many words for github-file");
    expect(failure).toContain("the words it wants, in order");
  });

  test("a command with no parameters refuses its first word", () => {
    const failure = (() => {
      try {
        argsFor("todos", [], words("x"));
        return "it filled it";
      } catch (cause) {
        return why(cause);
      }
    })();
    expect(failure).toContain("todos takes no words at all");
  });

  test("a list or record word arrives plain, not as a Nushell value", () => {
    const bag = argsFor(
      "x",
      [{ name: "v", type: "any", required: true, description: "" }],
      words({ kind: "record", entries: [["a", 1]] } as never),
    );
    expect(bag).toEqual({ v: { a: 1 } });
  });
});

describe("the words a command answers with", () => {
  test("nothing said is nothing, and every other text is itself", () => {
    expect(textAnswer("")).toBe(null);
    expect(textAnswer('[{"a":1}]')).toBe('[{"a":1}]');
  });
});
