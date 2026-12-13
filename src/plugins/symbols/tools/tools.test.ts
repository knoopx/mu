// The symbols tools are the read side of the project: they index the files under
// the working directory and answer questions about them without changing anything.
// The test setup hands the working directory an in-memory volume, so each test
// plants a throwaway file or two there and reads the answer back. The index, the
// parse and the search beneath each command are tested beside themselves; this
// file stands at the command — the shape a model sees, the refusal that answers
// before the project is read, and the figures the answer carries.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { join } from "node:path";
import { fakeDisk } from "../../../../test/disk";
import {
  DEPENDENCIES_MARK,
  FIND_MARK,
  OUTLINE_MARK,
  REFERENCES_MARK,
  SYMBOLS_DEPENDENCIES_TOOL,
  SYMBOLS_FIND_TOOL,
  SYMBOLS_OUTLINE_TOOL,
  SYMBOLS_REFERENCES_TOOL,
} from "../constants";
import { symbolsDependenciesCommand } from "./symbolsDependencies";
import { symbolsFindCommand } from "./symbolsFind";
import { symbolsOutlineCommand } from "./symbolsOutline";
import { symbolsReferencesCommand } from "./symbolsReferences";

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const result = (await (
    command as { execute: (...args: unknown[]) => Promise<unknown> }
  ).execute("call", params, undefined)) as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

// Every tool scans the working directory, so a project is a folder of files under
// it on the volume the test setup stands up. Each test's folder is its own and is
// taken away afterwards, so one scan never reads another's files.
const root = process.cwd();
const made: string[] = [];
const project = (label: string, files: Record<string, string>): string => {
  const dir = `probe-${label}`;
  made.push(dir);
  for (const [path, text] of Object.entries(files)) {
    fakeDisk.hold(join(root, dir, path), text);
  }
  return dir;
};

beforeEach(() => {
  made.length = 0;
});
afterEach(() => {
  for (const dir of made) fakeDisk.drop(join(root, dir));
});

describe("the symbols tools' shape", () => {
  test("each names itself the way the registry and the constants know it", () => {
    expect(symbolsOutlineCommand.name).toBe(SYMBOLS_OUTLINE_TOOL);
    expect(symbolsFindCommand.name).toBe(SYMBOLS_FIND_TOOL);
    expect(symbolsReferencesCommand.name).toBe(SYMBOLS_REFERENCES_TOOL);
    expect(symbolsDependenciesCommand.name).toBe(SYMBOLS_DEPENDENCIES_TOOL);
  });

  test("each carries the mark the panel draws for it", () => {
    expect(symbolsOutlineCommand.icon).toBe(OUTLINE_MARK);
    expect(symbolsFindCommand.icon).toBe(FIND_MARK);
    expect(symbolsReferencesCommand.icon).toBe(REFERENCES_MARK);
    expect(symbolsDependenciesCommand.icon).toBe(DEPENDENCIES_MARK);
  });

  test("each reads without writing, so many may run at once", () => {
    for (const command of [
      symbolsOutlineCommand,
      symbolsFindCommand,
      symbolsReferencesCommand,
      symbolsDependenciesCommand,
    ]) {
      expect(command.executionMode).toBe("parallel");
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.promptSnippet?.length ?? 0).toBeGreaterThan(0);
      expect(Array.isArray(command.promptGuidelines)).toBe(true);
      expect(command.promptGuidelines?.length ?? 0).toBeGreaterThan(0);
    }
  });

  test("outline, find and references want a name; dependencies asks nothing", () => {
    const outline = symbolsOutlineCommand.parameters as { required?: string[] };
    const find = symbolsFindCommand.parameters as { required?: string[] };
    const references = symbolsReferencesCommand.parameters as {
      required?: string[];
    };
    const dependencies = symbolsDependenciesCommand.parameters as {
      required?: string[];
    };
    expect(outline.required ?? []).toEqual(["path"]);
    expect(find.required ?? []).toEqual(["name"]);
    expect(references.required ?? []).toEqual(["name"]);
    expect(dependencies.required ?? []).toEqual([]);
  });
});

describe("symbols-outline", () => {
  test("it lists the definitions one file holds", async () => {
    const dir = project("outline", {
      "src/a.ts":
        "export function alpha(): void {}\n" + "export class Beta {}\n",
    });
    const answer = await call(symbolsOutlineCommand, {
      path: `${dir}/src/a.ts`,
    });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.symbols).toBe(2);
    expect((answer.details.rows as unknown[]).length).toBe(2);
  });

  test("it refuses a call with no file", async () => {
    const answer = await call(symbolsOutlineCommand, { path: "" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("path");
  });

  test("it names a file that is not there", async () => {
    const answer = await call(symbolsOutlineCommand, {
      path: "probe-nothing/src/x.ts",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no such file");
  });

  test("it names a folder instead of reading it", async () => {
    const dir = project("outlinefolder", {
      "src/a.ts": "export function a(): void {}\n",
    });
    const answer = await call(symbolsOutlineCommand, { path: dir });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("is a folder");
  });
});

describe("symbols-find", () => {
  test("it finds a definition by name", async () => {
    project("find", { "src/a.ts": "export function gamma(): void {}\n" });
    const answer = await call(symbolsFindCommand, { name: "gamma" });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.definitions).toBe(1);
    expect(answer.details.ambiguous).toBe(false);
  });

  test("it refuses a call with no name", async () => {
    const answer = await call(symbolsFindCommand, { name: "" });
    expect(answer.details.status).toBe("failed");
  });

  test("it answers empty when the name is not declared anywhere", async () => {
    project("findempty", { "src/a.ts": "export function delta(): void {}\n" });
    const answer = await call(symbolsFindCommand, { name: "zzzNotDeclared" });
    expect(answer.details.status).toBe("empty");
    expect(answer.details.definitions).toBe(0);
  });
});

describe("symbols-references", () => {
  test("it answers who uses a name", async () => {
    project("refs", {
      "src/a.ts": "export function epsilon(): void {}\nepsilon();\n",
      "src/b.ts": 'import { epsilon } from "./a";\nepsilon();\n',
    });
    const answer = await call(symbolsReferencesCommand, { name: "epsilon" });
    expect(answer.details.status).toBe("ok");
    expect(Number(answer.details.sites)).toBeGreaterThan(0);
    expect(Number(answer.details.files)).toBeGreaterThanOrEqual(1);
  });

  test("it refuses a call with no name", async () => {
    const answer = await call(symbolsReferencesCommand, { name: "" });
    expect(answer.details.status).toBe("failed");
  });

  test("it answers empty when nothing says the name", async () => {
    project("refsnothing", { "src/a.ts": "export function zeta(): void {}\n" });
    const answer = await call(symbolsReferencesCommand, {
      name: "zzzNotSaidEither",
    });
    expect(answer.details.status).toBe("empty");
  });
});

describe("symbols-dependencies", () => {
  test("it answers the graph around a file", async () => {
    const dir = project("deps", {
      "src/a.ts":
        'import { helper } from "./b";\n' +
        "export function eta(): void { helper(); }\n",
      "src/b.ts": "export function helper(): void {}\n",
    });
    const answer = await call(symbolsDependenciesCommand, {
      path: `${dir}/src/a.ts`,
    });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.fan_out).toBe(1);
    expect(answer.details.fan_in).toBe(0);
  });

  test("it answers the whole project when no file is named", async () => {
    project("depsproject", {
      "src/a.ts":
        'import { helper } from "./b";\n' +
        "export function theta(): void { helper(); }\n",
      "src/b.ts": "export function helper(): void {}\n",
    });
    const answer = await call(symbolsDependenciesCommand, {});
    expect(answer.details.status).toBe("ok");
    expect(answer.details.edges).toBe(1);
  });

  test("it names a file that is not in the project", async () => {
    project("depsmissing", { "src/a.ts": "export function iota(): void {}\n" });
    const answer = await call(symbolsDependenciesCommand, {
      path: "probe-nope/src/x.ts",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no file of this project");
  });
});
