import { describe, expect, test } from "bun:test";

import { codemodeArgsOf } from "./args";

const textOf = (args: string): string[] =>
  codemodeArgsOf(args).map((r) => r.text);
const kindOf = (args: string): [string, string][] =>
  codemodeArgsOf(args).map((r) => [r.kind, r.text]);

describe("codemodeArgsOf", () => {
  test("the key and the value are different kinds of thing", () => {
    expect(kindOf('{"path":"src/a.ts","from":"@"}')).toEqual([
      ["plain", "{"],
      ["property", '"path"'],
      ["plain", ":"],
      ["string", '"src/a.ts"'],
      ["plain", ","],
      ["property", '"from"'],
      ["plain", ":"],
      ["string", '"@"'],
      ["plain", "}"],
    ]);
  });

  test("a preview spelled as an object literal reads the same way", () => {
    expect(kindOf("{ limit: 200 }")).toEqual([
      ["plain", "{ "],
      ["property", "limit"],
      ["plain", ": "],
      ["number", "200"],
      ["plain", " }"],
    ]);
  });

  test("a flag and a missing value stand out from the strings around them", () => {
    expect(kindOf("{ refresh: true, tag: null, n: -1.5e3 }")).toEqual([
      ["plain", "{ "],
      ["property", "refresh"],
      ["plain", ": "],
      ["constant", "true"],
      ["plain", ", "],
      ["property", "tag"],
      ["plain", ": "],
      ["constant", "null"],
      ["plain", ", "],
      ["property", "n"],
      ["plain", ": "],
      ["number", "-1.5e3"],
      ["plain", " }"],
    ]);
  });

  test("an escaped quote stays inside the string it was written in", () => {
    expect(textOf('{"command":"echo \\"hi\\" && ls"}')).toEqual([
      "{",
      '"command"',
      ":",
      '"echo \\"hi\\" && ls"',
      "}",
    ]);
  });

  test("a payload clipped mid-string is still read as far as it goes", () => {
    const clipped = '{"command":"cd ~/Projects && nix build .#mu && ech';
    const runs = codemodeArgsOf(clipped);

    expect(runs.at(-1)).toEqual({
      kind: "string",
      text: '"cd ~/Projects && nix build .#mu && ech',
    });
    expect(runs.map((run) => run.text).join("")).toBe(clipped);
  });

  test("the runs are the payload, cut up and put back", () => {
    for (const payload of [
      "",
      "{}",
      '{"points":[["Jan",12],["Feb",98]],"unit":"ms"}',
      "not json at all",
      '{"nested":{"a":[1,2,{"b":false}]}}',
    ])
      expect(
        codemodeArgsOf(payload)
          .map((run) => run.text)
          .join(""),
      ).toBe(payload);
  });
});
