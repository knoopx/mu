import { describe, expect, test } from "bun:test";

import { applyPlans } from "./apply";
import { planExtract } from "./extract";
import { project, read } from "../test/project";

const TOOL = `import { join } from "node:path";
import type { Shape } from "./shape";
import { helper, keep } from "./helper";

export function build(shape: Shape): unknown {
  return join(helper(shape), keep());
}

export function useBuild(): void {
  build({ width: 1 });
}

export function other(): void {}
`;

const work = (): string =>
  project({
    "src/lib/tool.ts": TOOL,
    "src/lib/shape.ts": "export type Shape = { width: number };\n",
    "src/lib/helper.ts":
      'export function helper(shape: unknown): string {\n  return String(shape);\n}\n\nexport function keep(): string {\n  return "";\n}\n',
    "src/other.ts": `import { build, other } from "./lib/tool";
import type { Shape } from "./lib/shape";

export function go(shape: Shape): void {
  build(shape);
  other();
}

export { build as make } from "./lib/tool";
`,
  });

const ask = { name: "build", file: "", at: 0, into: "" };

describe("extracting a definition into a file of its own", () => {
  test("the statement moves, is exported, and the imports that reach it follow", async () => {
    const root = work();
    const plan = await planExtract(root, ask);
    expect(plan.error).toBe("");
    expect(plan.into).toBe("src/lib/build.ts");
    expect(plan.carries).toEqual(["helper", "join", "keep", "Shape"]);

    const written = await applyPlans(plan.plans);
    expect(written.refused).toEqual([]);
    expect(written.written.map((one) => one.file).sort()).toEqual([
      "src/lib/build.ts",
      "src/lib/tool.ts",
      "src/other.ts",
    ]);

    const moved = read(root, "src/lib/build.ts");
    expect(moved).toContain('import { join } from "node:path";');
    expect(moved).toContain('import type { Shape } from "./shape";');
    expect(moved).toContain('import { helper, keep } from "./helper";');
    expect(moved).toContain("export function build(shape: Shape): unknown {");

    // the old file no longer defines it, and imports it back for its own use
    const origin = read(root, "src/lib/tool.ts");
    expect(origin).not.toContain("export function build(");
    expect(origin).toContain('import { build } from "./build";');
    expect(origin).toContain("build({ width: 1 });");

    // a list of two names is split: one moves, one stays
    const other = read(root, "src/other.ts");
    expect(other).toContain('import { other } from "./lib/tool";');
    expect(other).toContain('import { build } from "./lib/build";');
    expect(other).toContain('export { build as make } from "./lib/build";');
    expect(other).not.toContain('import { build, other } from "./lib/tool";');
  });

  test("`into` names the file, and a file already there is refused", async () => {
    const root = work();
    const named = await planExtract(root, {
      ...ask,
      into: "src/shared/builder.ts",
    });
    expect(named.into).toBe("src/shared/builder.ts");
    expect(named.error).toBe("");

    const written = await applyPlans(named.plans);
    expect(written.written).toContainEqual({
      file: "src/shared/builder.ts",
      sites: 1,
      note: expect.any(String),
      error: "",
    });

    const clash = await planExtract(root, { ...ask, into: "src/lib/shape.ts" });
    expect(clash.error).toContain("is already in the project");
    expect(clash.plans).toEqual([]);
  });

  test("a definition reading what the file keeps to itself is refused", async () => {
    const root = project({
      "src/a.ts": `const LOCAL = 2;

export function build(): number {
  return LOCAL;
}
`,
    });

    const plan = await planExtract(root, ask);
    expect(plan.error).toContain("keeps to itself");
    expect(plan.error).toContain("`LOCAL`");
    expect(plan.plans).toEqual([]);
  });

  test("a nested definition, an `export default`, and a shared statement are refused", async () => {
    const nested = await planExtract(
      project({
        "src/a.ts":
          "export function outer(): void {\n  function inner(): void {}\n  inner();\n}\n",
      }),
      { name: "inner", file: "", at: 0, into: "" },
    );
    expect(nested.error).toContain("inside another definition");

    const defaulted = await planExtract(
      project({ "src/a.ts": "export default function build(): void {}\n" }),
      ask,
    );
    expect(defaulted.error).toContain("export default");

    const shared = await planExtract(
      project({ "src/a.ts": "export const one = 1, build = 2;\n" }),
      ask,
    );
    expect(shared.error).toContain("defines");
  });

  test("a name nothing imports moves without touching other files", async () => {
    const root = project({
      "src/lib/tool.ts": "export function build(): void {}\n",
      "src/other.ts": "export function go(): void {}\n",
    });

    const plan = await planExtract(root, ask);
    const written = await applyPlans(plan.plans);

    expect(written.written.map((one) => one.file).sort()).toEqual([
      "src/lib/build.ts",
      "src/lib/tool.ts",
    ]);
    expect(read(root, "src/lib/tool.ts")).toBe("");
    expect(read(root, "src/lib/build.ts")).toContain("export function build(");
  });
});
