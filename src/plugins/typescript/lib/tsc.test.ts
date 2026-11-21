import { fakeDisk } from "../../../../test/disk";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

import type { CheckRun, Checker } from "../../core/lib/checks/types";
import { tscLinter } from "./tsc";

const project = (files: Record<string, string>): string => {
  const root = fakeDisk.folder("mu-typescript-check");
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(root, name), text, "utf8");
  return root;
};

const TYPED = { compilerOptions: { strict: true } };

const runOf = (
  options: {
    config?: unknown;
    configOutcome?: Partial<CheckRun>;
    outcome?: Partial<CheckRun>;
  } = {},
): { asked: string[][]; run: Checker } => {
  const asked: string[][] = [];

  const run: Checker = async (_binary, args) => {
    asked.push([...args]);
    const base = {
      text: "",
      timedOut: false,
      missing: false,
      command: args.join(" "),
    };

    if (args.includes("--showConfig"))
      return {
        ...base,
        code: 0,
        text: JSON.stringify(options.config ?? TYPED),
        ...options.configOutcome,
      };

    return { ...base, code: 1, ...options.outcome };
  };

  return { asked, run };
};

const checksOf = (asked: string[][]): string[][] =>
  asked.filter((args) => !args.includes("--showConfig"));

const broken = (file: string): string =>
  `${file}(5,3): error TS2304: Cannot find name 'panelPd'.`;

describe("the check one written file starts", () => {
  test("a folder with no tsconfig.json starts no check", async () => {
    const { asked, run } = runOf();

    expect(
      await tscLinter.lint(["/project/src/a.ts"], "/project", run),
    ).toBeNull();
    expect(asked).toEqual([]);
  });

  test("the project's own config is resolved once, through its tsconfig", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { asked, run } = runOf({ outcome: { code: 0 } });

    await tscLinter.lint(
      [join(root, "src/a.ts"), join(root, "src/b.ts")],
      root,
      run,
    );

    expect(asked.filter((args) => args.includes("--showConfig"))).toEqual([
      ["--showConfig", "-p", "tsconfig.json"],
    ]);
  });

  test("one check runs per written file, and that file is the only source", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { asked, run } = runOf({ outcome: { code: 0 } });

    await tscLinter.lint(
      [join(root, "src/a.ts"), join(root, "src/b.ts")],
      root,
      run,
    );

    const checks = checksOf(asked);
    expect(checks).toHaveLength(2);
    expect(checks[0]?.filter((arg) => arg.endsWith(".ts"))).toEqual([
      join(root, "src/a.ts"),
    ]);
    expect(checks[1]?.filter((arg) => arg.endsWith(".ts"))).toEqual([
      join(root, "src/b.ts"),
    ]);
  });

  test("the settings the checker resolved for the project ride on the line", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { asked, run } = runOf({
      config: {
        compilerOptions: {
          target: "es2022",
          lib: ["es2022", "dom"],
          moduleResolution: "bundler",
          jsx: "react-jsx",
          jsxImportSource: "@gpuix/react",
          strict: true,
          noUncheckedIndexedAccess: false,
        },
      },
      outcome: { code: 0 },
    });

    await tscLinter.lint([join(root, "src/a.ts")], root, run);

    const line = checksOf(asked)[0] ?? [];
    expect(line).toContain("--target");
    expect(line).toContain("es2022");
    expect(line).toContain("--lib");
    expect(line).toContain("es2022,dom");
    expect(line).toContain("--moduleResolution");
    expect(line).toContain("bundler");
    expect(line).toContain("--jsx");
    expect(line).toContain("react-jsx");
    expect(line).toContain("--jsxImportSource");
    expect(line).toContain("@gpuix/react");
    expect(line).toContain("--strict");
    expect(line).not.toContain("--noUncheckedIndexedAccess");
    expect(line).toContain("--noEmit");
  });

  test("the declarations the project's config names ride on the line", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { asked, run } = runOf({
      config: {
        files: ["./src/types/assets.d.ts", "./src/a.ts"],
        compilerOptions: { strict: true },
      },
      outcome: { code: 0 },
    });

    await tscLinter.lint([join(root, "src/a.ts")], root, run);

    expect(checksOf(asked)[0]).toContain("./src/types/assets.d.ts");
  });

  test("a clean file says nothing", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { run } = runOf({ outcome: { code: 0 } });

    expect(
      await tscLinter.lint([join(root, "src/a.ts")], root, run),
    ).toBeNull();
  });

  test("a project with no checker installed says nothing", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { asked, run } = runOf({
      configOutcome: { missing: true, text: "tsc: not found" },
    });

    expect(
      await tscLinter.lint([join(root, "src/a.ts")], root, run),
    ).toBeNull();
    expect(checksOf(asked)).toEqual([]);
  });

  test("a config the checker cannot read says nothing", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { asked, run } = runOf({
      configOutcome: { code: 1, text: "error TS5083: Cannot read file." },
      outcome: { text: broken("src/a.ts") },
    });

    expect(
      await tscLinter.lint([join(root, "src/a.ts")], root, run),
    ).toBeNull();
    expect(checksOf(asked)).toEqual([]);
  });

  test("a check that ran out of its time says nothing", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { run } = runOf({
      outcome: { timedOut: true, text: broken("src/a.ts") },
    });

    expect(
      await tscLinter.lint([join(root, "src/a.ts")], root, run),
    ).toBeNull();
  });
});

describe("which findings reach the answer", () => {
  test("the written file is the only file the check reports", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { run } = runOf({
      outcome: {
        text: [
          broken("src/other.ts"),
          "src/other.ts(9,1): error TS2322: Type 'x' is not assignable to type 'y'.",
          "src/hooks/useBoard.ts(58,19): error TS18046: 'state' is of type 'unknown'.",
          "Found 3 errors in 2 files.",
          broken("src/a.ts"),
        ].join("\n"),
      },
    });

    const report = await tscLinter.lint([join(root, "src/a.ts")], root, run);

    expect(report).toBe(
      `tsc --noEmit src/a.ts reported:\n${broken("src/a.ts")}`,
    );
    expect(report).not.toContain("src/other.ts");
    expect(report).not.toContain("useBoard");
  });

  test("a file with no finding of its own says nothing", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { run } = runOf({
      outcome: {
        text: `${broken("src/other.ts")}\n  The types of a.b.c are incompatible between these types.`,
      },
    });

    expect(
      await tscLinter.lint([join(root, "src/a.ts")], root, run),
    ).toBeNull();
  });

  test("tsc's own line survives, so the log can stand it on the file", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { run } = runOf({ outcome: { text: broken("src/a.ts") } });

    const report = await tscLinter.lint([join(root, "src/a.ts")], root, run);

    expect(report).toContain("src/a.ts(5,3): error TS2304:");
  });

  test("a module the project's `paths` answers is not a missing one", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { run } = runOf({
      config: {
        compilerOptions: { baseUrl: ".", paths: { "@app/*": ["src/*"] } },
      },
      outcome: {
        text: "src/a.ts(2,19): error TS2307: Cannot find module '@app/board' or its corresponding type declarations.",
      },
    });

    expect(
      await tscLinter.lint([join(root, "src/a.ts")], root, run),
    ).toBeNull();
  });

  test("a module nobody answers is still reported", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const { run } = runOf({
      config: { compilerOptions: { paths: { "@app/*": ["src/*"] } } },
      outcome: {
        text: "src/a.ts(2,19): error TS2307: Cannot find module './board' or its corresponding type declarations.",
      },
    });

    const report = await tscLinter.lint([join(root, "src/a.ts")], root, run);

    expect(report).toContain("Cannot find module './board'");
  });

  test("a written file keeps its own findings, and no more than thirty", async () => {
    const root = project({ "tsconfig.json": "{}" });
    const many = Array.from(
      { length: 40 },
      (_unused, i) => `src/a.ts(${i + 1},3): error TS2304: Cannot name ${i}.`,
    ).join("\n");
    const { run } = runOf({ outcome: { text: many } });

    const report = await tscLinter.lint([join(root, "src/a.ts")], root, run);

    expect((report ?? "").split("\n")).toHaveLength(31);
  });
});
