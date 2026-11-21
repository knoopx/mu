import { describe, expect, test } from "bun:test";

import { applyPlans } from "./apply";
import { candidatesFor, planFixImports } from "./relocated";
import { project, read } from "../test/project";

const repair = async (root: string, asking = { scope: "", limit: 200 }) => {
  const plan = await planFixImports(root, asking);
  const written = await applyPlans(plan.plans);
  return { plan, written };
};

describe("pointing a path at the file that carries the name", () => {
  test("a path left behind by a move is pointed at where the file stands now", async () => {
    const root = project({
      "src/a.ts": `import { build } from "./gone";
import { note } from "./here/note";

export function go(): void {
  build(note());
}
`,
      "src/here/note.ts": 'export function note(): string {\n  return "";\n}\n',
      "src/here/gone.ts": "export function build(): void {}\n",
    });

    const { plan, written } = await repair(root);

    expect(plan.specifiers).toBe(1);
    expect(written.written.map((one) => one.file)).toEqual(["src/a.ts"]);

    const text = read(root, "src/a.ts");
    expect(text).toContain('import { build } from "./here/gone";');
    expect(text).toContain('import { note } from "./here/note";');
  });

  test("a path that fits two files is left for a person, with both named", async () => {
    const root = project({
      "src/a.ts": 'import { build } from "./gone";\nbuild();\n',
      "src/one/gone.ts": "export function build(): void {}\n",
      "src/two/gone.ts": "export function build(): void {}\n",
    });

    const { plan, written } = await repair(root);

    expect(plan.specifiers).toBe(0);
    expect(written.written).toEqual([]);
    expect(plan.notes[0]?.why).toContain("2 files could be it");
    expect(plan.notes[0]?.why).toContain("src/one/gone.ts");
  });

  test("a path leading to a name nowhere else stands is only named", async () => {
    const root = project({
      "src/a.ts": 'import { build } from "./gone";\nbuild();\n',
    });

    const { plan, written } = await repair(root);

    expect(plan.specifiers).toBe(0);
    expect(written.written).toEqual([]);
    expect(plan.notes[0]?.why).toContain(
      "nothing in the project carries that name",
    );
  });

  test("a path that stands is not touched, and a path outside the project is not either", async () => {
    const root = project({
      "src/a.ts":
        'import { join } from "node:path";\nimport { one } from "./one";\nexport const TWO = one;\n',
      "src/one.ts": "export const one = 1;\n",
    });

    const { plan, written } = await repair(root);

    expect(plan.scanned).toBe(2);
    expect(plan.specifiers).toBe(0);
    expect(written.written).toEqual([]);
  });

  test("a file writing its extensions keeps writing them", async () => {
    const root = project({
      "src/a.ts":
        'import { build } from "./gone";\nimport { note } from "./here/note.ts";\nexport const X = note;\nbuild();\n',
      "src/here/note.ts": 'export function note(): string {\n  return "";\n}\n',
      "src/here/gone.ts": "export function build(): void {}\n",
    });

    const { written } = await repair(root);

    expect(written.refused).toEqual([]);
    expect(read(root, "src/a.ts")).toContain(
      'import { build } from "./here/gone.ts";',
    );
  });

  test("a broken path is traced by the whole tail, then by its last segment", () => {
    const every = ["src/here/build.ts", "src/build.ts", "src/other.ts"];

    // the folder is kept in the path, and an extension is not part of the name
    expect(candidatesFor("./here/build", "src/a.ts", every)).toEqual([
      "src/here/build.ts",
    ]);
    expect(candidatesFor("./here/build.ts", "src/a.ts", every)).toEqual([
      "src/here/build.ts",
    ]);

    // only the name is left, and two files answer to it
    expect(candidatesFor("./gone/build", "src/a.ts", every)).toEqual([
      "src/here/build.ts",
      "src/build.ts",
    ]);

    expect(candidatesFor("./gone/nothing", "src/a.ts", every)).toEqual([]);
    expect(candidatesFor("lodash", "src/a.ts", every)).toEqual([]);
  });
});
