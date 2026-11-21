import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import { MAX_SCRIPT_COMMANDS } from "../constants";
import { readScripts } from "./scripts";

const folder = (files: Record<string, string>): string => {
  const root = mkdtempSync(join(tmpdir(), "mu-typescript-"));
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(root, name), text, "utf8");
  return root;
};

const pkg = (packageJson: string): string =>
  folder({ "package.json": packageJson });

const namesOf = (root: string): string[] =>
  readScripts(root).map((script) => script.name);

describe("readScripts", () => {
  test("the scripts, in the order the file writes them", () => {
    const root = pkg(
      JSON.stringify({
        name: "app",
        scripts: {
          dev: "bun --hot app.tsx",
          test: "bun test",
          typecheck: "tsc --noEmit",
          build: "bun build app.tsx",
        },
      }),
    );

    expect(namesOf(root)).toEqual(["dev", "test", "typecheck", "build"]);
    expect(readScripts(root)[1]).toEqual({ name: "test", command: "bun test" });
  });

  test("the command is kept as the project wrote it, only trimmed", () => {
    const root = pkg(
      JSON.stringify({ scripts: { "format:check": "  prettier --check .  " } }),
    );

    expect(readScripts(root)).toEqual([
      { name: "format:check", command: "prettier --check ." },
    ]);
  });

  test("a folder with no package.json has no scripts", () => {
    expect(namesOf(mkdtempSync(join(tmpdir(), "mu-empty-")))).toEqual([]);
  });

  test("a package.json that is not JSON has no scripts", () => {
    expect(namesOf(pkg('{ "scripts": { "dev": "bun" },, }'))).toEqual([]);
  });

  test("a package.json that is not an object has no scripts", () => {
    expect(namesOf(pkg("[]"))).toEqual([]);
    expect(namesOf(pkg('"dev"'))).toEqual([]);
    expect(namesOf(pkg("null"))).toEqual([]);
  });

  test("a scripts table that is not a table has no scripts", () => {
    expect(namesOf(pkg(JSON.stringify({ name: "app" })))).toEqual([]);
    expect(namesOf(pkg(JSON.stringify({ scripts: "dev" })))).toEqual([]);
    expect(namesOf(pkg(JSON.stringify({ scripts: ["dev"] })))).toEqual([]);
    expect(namesOf(pkg(JSON.stringify({ scripts: null })))).toEqual([]);
  });

  test("an entry that runs nothing is left out", () => {
    const root = pkg(
      JSON.stringify({
        scripts: {
          dev: "   ",
          prepare: 42,
          hooks: { predev: "x" },
          none: null,
          real: "bun test",
        },
      }),
    );

    expect(namesOf(root)).toEqual(["real"]);
  });

  test("a key the composer could not type as one command is left out", () => {
    const root = pkg(
      JSON.stringify({
        scripts: {
          "run dev": "bun app.tsx",
          "-dev": "bun app.tsx",
          "/dev": "bun app.tsx",
          ".hidden": "bun app.tsx",
          "dev:all": "bun app.tsx",
          "lint:fix": "bun lint --fix",
          build_prod: "bun build",
          "gen+1": "bun gen",
          "a.b": "bun a",
        },
      }),
    );

    expect(namesOf(root)).toEqual([
      "dev:all",
      "lint:fix",
      "build_prod",
      "gen+1",
      "a.b",
    ]);
  });

  test("a project of a hundred scripts is a palette of a bounded list", () => {
    const scripts: Record<string, string> = {};
    for (let i = 0; i < 100; i++)
      scripts[`task${String(i)}`] = `bun t${String(i)}`;

    expect(readScripts(pkg(JSON.stringify({ scripts })))).toHaveLength(
      MAX_SCRIPT_COMMANDS,
    );
  });

  test("a directory named package.json is not a project", () => {
    const root = mkdtempSync(join(tmpdir(), "mu-typescript-dir-"));
    mkdirSync(join(root, "package.json"));

    expect(namesOf(root)).toEqual([]);
  });
});
