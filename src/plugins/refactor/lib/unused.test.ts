import { describe, expect, test } from "bun:test";

import { applyPlans } from "./apply";
import { planDropImports } from "./unused";
import { project, read } from "../test/project";

const sweep = async (
  root: string,
  asking = { file: "", scope: "", limit: 200 },
) => {
  const plan = await planDropImports(root, asking);
  const written = await applyPlans(plan.plans);
  return { plan, written };
};

describe("dropping imports the file never spells again", () => {
  test("one name out of a list, and the whole line when all of them go", async () => {
    const root = project({
      "src/a.ts": `import { used, gone, alsoGone } from "./b";
import { stale } from "./c";

export function go(): void {
  used();
}
`,
      "src/b.ts":
        "export function used(): void {}\nexport function gone(): void {}\nexport function alsoGone(): void {}\n",
      "src/c.ts": "export const stale = 1;\n",
    });

    const { plan, written } = await sweep(root);

    expect(plan.error).toBe("");
    expect(plan.bindings).toBe(3);
    expect(written.written.map((one) => one.file)).toEqual(["src/a.ts"]);

    const text = read(root, "src/a.ts");
    expect(text).toContain('import { used } from "./b";');
    expect(text).not.toContain("./c");
    expect(text).not.toContain("alsoGone");
  });

  test("a name used only in a type, a JSX element, or a hand-on export is kept", async () => {
    const root = project({
      "src/a.tsx": `import type { Shape } from "./shape";
import { Row } from "./row";
import { handed } from "./handed";

export function draw(shape: Shape): unknown {
  return <Row />;
}

export { handed };
`,
    });

    const { plan, written } = await sweep(root);

    expect(plan.bindings).toBe(0);
    expect(written.written).toEqual([]);
    expect(read(root, "src/a.tsx")).toContain(
      'import { handed } from "./handed";',
    );
  });

  test("a bare side-effect import is never touched, and a default binding is", async () => {
    const root = project({
      "src/a.ts":
        'import "./styles.css";\nimport panel from "./panel";\n\nexport const NOTHING = 1;\n',
    });

    const { plan, written } = await sweep(root);

    expect(plan.bindings).toBe(1);
    expect(written.written).toHaveLength(1);
    const text = read(root, "src/a.ts");
    expect(text).toContain('import "./styles.css";');
    expect(text).not.toContain("panel");
  });

  test("a line reaching another module's definitions is left for a person", async () => {
    const root = project({
      "src/a.ts": 'export { one, two } from "./b";\n',
      "src/b.ts": "export const one = 1;\nexport const two = 2;\n",
    });

    const { plan, written } = await sweep(root);

    expect(plan.bindings).toBe(0);
    expect(written.written).toEqual([]);
    expect(plan.notes[0]?.why).toContain("another module");
    expect(read(root, "src/a.ts")).toContain('export { one, two } from "./b";');
  });
});
