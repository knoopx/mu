import { fakeDisk } from "../../../../test/disk";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

import { SCRIPT_ICON } from "../constants";
import { scriptCommandOf, scriptCommandsOf } from "./command";
import type { ProjectRuntime } from "../../core/lib/packages/runtime";

const project = (files: Record<string, string>): string => {
  const root = fakeDisk.folder("mu-typescript-command");
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(root, name), text, "utf8");
  return root;
};

const BUN: ProjectRuntime = {
  id: "bun",
  lockfiles: ["bun.lock"],
  runOf: (script) => `bun run ${script}`,
  toolOf: (binary) => ["bunx", binary],
};

const NODE: ProjectRuntime = {
  id: "node",
  lockfiles: ["package-lock.json"],
  runOf: (script) => `npm run ${script}`,
  toolOf: (binary) => ["npx", binary],
};

describe("the row one script becomes", () => {
  test("the name wears the `nodejs:` namespace, whatever runs the folder", () => {
    expect(
      scriptCommandOf(BUN, { name: "dev", command: "bun app.tsx" }).name,
    ).toBe("nodejs:dev");
    expect(
      scriptCommandOf(NODE, { name: "dev", command: "webpack" }).name,
    ).toBe("nodejs:dev");
  });

  test("`run` is the line the shell spawns, in the folder's runtime", () => {
    expect(
      scriptCommandOf(BUN, { name: "test", command: "bun test" }).run,
    ).toBe("bun run test");
    expect(scriptCommandOf(NODE, { name: "test", command: "jest" }).run).toBe(
      "npm run test",
    );
  });

  test("the description is the project's own command line, added to by nobody", () => {
    const row = scriptCommandOf(BUN, {
      name: "dev",
      command: "bun --hot app.tsx",
    });

    expect(row.description).toBe("bun --hot app.tsx");
    expect(row.icon).toBe(SCRIPT_ICON);
  });

  test("a command runs a thing and opens nothing", () => {
    const row = scriptCommandOf(BUN, { name: "dev", command: "bun app.tsx" });

    expect(row.run).not.toBe("");
    expect(row.target).toBeUndefined();
    expect(row.keybinding).toBeUndefined();
  });
});

describe("scriptCommandsOf", () => {
  test("a bun folder's scripts are `nodejs:` commands run by bun, in the file's order", () => {
    const root = project({
      "bun.lock": "",
      "package.json": JSON.stringify({
        scripts: { dev: "bun app.tsx", "format:check": "prettier --check ." },
      }),
    });

    expect(scriptCommandsOf(root)).toEqual([
      {
        name: "nodejs:dev",
        description: "bun app.tsx",
        icon: SCRIPT_ICON,
        run: "bun run dev",
      },
      {
        name: "nodejs:format:check",
        description: "prettier --check .",
        icon: SCRIPT_ICON,
        run: "bun run format:check",
      },
    ]);
  });

  test("the same script in a folder with a node lockfile is run by node", () => {
    const root = project({
      "yarn.lock": "",
      "package.json": JSON.stringify({ scripts: { build: "webpack" } }),
    });

    const [row] = scriptCommandsOf(root);
    expect(row?.name).toBe("nodejs:build");
    expect(row?.run).toBe("npm run build");
  });

  test("bun runs the scripts of a folder that carries both lockfiles", () => {
    const root = project({
      "package-lock.json": "",
      "bun.lock": "",
      "package.json": JSON.stringify({ scripts: { build: "webpack" } }),
    });

    expect(scriptCommandsOf(root)[0]?.run).toBe("bun run build");
  });

  test("a folder with no package.json contributes no commands", () => {
    expect(scriptCommandsOf(project({ "bun.lock": "" }))).toEqual([]);
  });
});
