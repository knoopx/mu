// The refactor tools rewrite source under the project's own folder, which the test
// setup hands an in-memory volume — so each test builds a throwaway project beside
// the working directory, on that volume, and reads the files back out of it. The
// planning and parsing beneath each command is tested beside itself; this file
// stands at the command — the shape a model sees, the refusal that answers before
// any file is read, and the wiring that turns a plan into written files.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fakeDisk } from "../../../../test/disk";
import {
  DROP_IMPORTS_MARK,
  DROP_IMPORTS_TOOL,
  EXTRACT_COMMAND,
  EXTRACT_MARK,
  FIX_IMPORTS_MARK,
  FIX_IMPORTS_TOOL,
  RENAME_COMMAND,
  RENAME_MARK,
} from "../constants";
import { refactorDropImportsCommand } from "./refactorDropImports";
import { refactorExtractCommand } from "./refactorExtract";
import { refactorFixImportsCommand } from "./refactorFixImports";
import { refactorRenameCommand } from "./refactorRename";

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

// The sweep reads the working directory, so a project is a folder of files under
// it, on the volume the test setup stands up. Each test's folder is its own and is
// taken away afterwards, so one sweep never reads another's files.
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
const read = (dir: string, path: string): string =>
  readFileSync(join(root, dir, path), "utf8");

beforeEach(() => {
  made.length = 0;
});
afterEach(() => {
  for (const dir of made) fakeDisk.drop(join(root, dir));
});

describe("the refactor tools' shape", () => {
  test("each names itself the way the registry and the constants know it", () => {
    expect(refactorRenameCommand.name).toBe(RENAME_COMMAND);
    expect(refactorExtractCommand.name).toBe(EXTRACT_COMMAND);
    expect(refactorDropImportsCommand.name).toBe(DROP_IMPORTS_TOOL);
    expect(refactorFixImportsCommand.name).toBe(FIX_IMPORTS_TOOL);
  });

  test("each carries the mark the panel draws for it", () => {
    expect(refactorRenameCommand.icon).toBe(RENAME_MARK);
    expect(refactorExtractCommand.icon).toBe(EXTRACT_MARK);
    expect(refactorDropImportsCommand.icon).toBe(DROP_IMPORTS_MARK);
    expect(refactorFixImportsCommand.icon).toBe(FIX_IMPORTS_MARK);
  });

  test("each runs one at a time and carries words that are not empty", () => {
    for (const command of [
      refactorRenameCommand,
      refactorExtractCommand,
      refactorDropImportsCommand,
      refactorFixImportsCommand,
    ]) {
      expect(command.executionMode).toBe("sequential");
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.promptSnippet?.length ?? 0).toBeGreaterThan(0);
      expect(Array.isArray(command.promptGuidelines)).toBe(true);
      expect(command.promptGuidelines?.length ?? 0).toBeGreaterThan(0);
    }
  });

  test("rename wants a name and a new name, extract wants a name", () => {
    expect(refactorRenameCommand.parameters.required).toEqual(["name", "to"]);
    expect(refactorExtractCommand.parameters.required).toEqual(["name"]);
  });

  test("drop-imports and fix-imports ask nothing of a call", () => {
    const drop = refactorDropImportsCommand.parameters as {
      properties: Record<string, unknown>;
      required?: string[];
    };
    const fix = refactorFixImportsCommand.parameters as {
      properties: Record<string, unknown>;
      required?: string[];
    };
    expect(drop.required ?? []).toEqual([]);
    expect(fix.required ?? []).toEqual([]);
    expect(Object.keys(drop.properties).sort()).toEqual([
      "file",
      "limit",
      "preview",
      "scope",
    ]);
    expect(Object.keys(fix.properties).sort()).toEqual([
      "limit",
      "preview",
      "scope",
    ]);
  });
});

describe("the refactor commands refuse before they read a file", () => {
  test("rename refuses a call with no name", async () => {
    const answer = await call(refactorRenameCommand, { name: "", to: "new" });
    expect(answer.details.status).toBe("refused");
    expect(answer.text).toContain("Not done");
  });

  test("rename refuses a call with no new name", async () => {
    const answer = await call(refactorRenameCommand, { name: "old", to: "  " });
    expect(answer.details.status).toBe("refused");
    expect(answer.text).toContain("Not done");
  });

  test("extract refuses a call with no name", async () => {
    const answer = await call(refactorExtractCommand, { name: "" });
    expect(answer.details.status).toBe("refused");
    expect(answer.text).toContain("Not done");
  });
});

describe("refactor-drop-imports", () => {
  test("it drops a binding the file never spells again", async () => {
    const dir = project("dropimports", {
      "src/a.ts":
        'import { used, gone } from "./b";\n' +
        "export function go(): void { used(); }\n",
      "src/b.ts":
        "export function used(): void {}\nexport function gone(): void {}\n",
    });
    const answer = await call(refactorDropImportsCommand, { scope: dir });
    expect(answer.details.status).toBe("written");
    expect(answer.details.files).toBe(1);
    const text = read(dir, "src/a.ts");
    expect(text).toContain('import { used } from "./b";');
    expect(text).not.toContain("gone");
  });

  test("it writes nothing in preview, and says what would go", async () => {
    const dir = project("droppreview", {
      "src/a.ts":
        'import { gone } from "./b";\nexport function go(): void {}\n',
      "src/b.ts": "export function gone(): void {}\n",
    });
    const answer = await call(refactorDropImportsCommand, {
      scope: dir,
      preview: true,
    });
    expect(answer.details.status).toBe("preview");
    expect(read(dir, "src/a.ts")).toContain("gone");
  });

  test("it answers a sweep that found nothing to do", async () => {
    const dir = project("dropnothing", {
      "src/a.ts":
        'import { used } from "./b";\nexport function go(): void { used(); }\n',
      "src/b.ts": "export function used(): void {}\n",
    });
    const answer = await call(refactorDropImportsCommand, { scope: dir });
    expect(answer.details.status).toBe("nothing");
  });
});

describe("refactor-fix-imports", () => {
  test("it points a path at the file that carries the name", async () => {
    const dir = project("fiximports", {
      "src/a.ts": 'import { build } from "./gone";\nbuild();\n',
      "src/here/gone.ts": "export function build(): void {}\n",
    });
    const answer = await call(refactorFixImportsCommand, { scope: dir });
    expect(answer.details.status).toBe("written");
    expect(read(dir, "src/a.ts")).toContain("./here/gone");
  });

  test("it leaves a path that fits more than one file for a person", async () => {
    const dir = project("fixambiguous", {
      "src/a.ts": 'import { build } from "./gone";\nbuild();\n',
      "src/one/gone.ts": "export function build(): void {}\n",
      "src/two/gone.ts": "export function build(): void {}\n",
    });
    const answer = await call(refactorFixImportsCommand, { scope: dir });
    expect(answer.details.status).toBe("nothing");
    expect(read(dir, "src/a.ts")).toContain("./gone");
  });
});

describe("refactor-rename", () => {
  test("it renames a definition everywhere the project spells it", async () => {
    const dir = project("rename", {
      "src/a.ts":
        "export function oldName(): void {}\noldName();\n" +
        'import { other } from "./b";\nother();\n',
      "src/b.ts": "export function other(): void {}\n",
    });
    const answer = await call(refactorRenameCommand, {
      name: "oldName",
      to: "newName",
      scope: dir,
    });
    expect(answer.details.status).toBe("written");
    expect(answer.details.name).toBe("oldName");
    expect(answer.details.to).toBe("newName");
    const text = read(dir, "src/a.ts");
    expect(text).toContain("newName");
    expect(text).not.toContain("oldName");
  });
});

describe("refactor-extract", () => {
  test("it lifts a definition into a file of its own", async () => {
    const dir = project("extract", {
      "src/a.ts":
        'import { helper } from "./b";\n' +
        "export function lifted(): number { return helper(); }\n",
      "src/b.ts": "export function helper(): number { return 1; }\n",
    });
    const answer = await call(refactorExtractCommand, { name: "lifted" });
    expect(answer.details.status).toBe("written");
    expect(answer.details.name).toBe("lifted");
    expect(String(answer.details.into)).toContain("lifted");
  });
});
