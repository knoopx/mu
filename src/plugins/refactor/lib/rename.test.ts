import { describe, expect, test } from "bun:test";

import { applyPlans } from "./apply";
import { edit } from "./edits";
import { planRename } from "./rename";
import { project, read, spelled } from "../test/project";

const work = (): string =>
  project({
    "src/index.ts": `import { build, build as make, shape } from "./build";
import { build } from "./other";

export function main(): void {
  build(shape());
  make();
  useIt();
}

function useIt(): void {
  build(shape());
}
`,
    "src/build.ts": `export function build(shape: unknown): void {}

function shapeRef(): unknown {
  return build(null);
}

const helper = 1;

export function second(): void {
  helper;
}
`,
    "src/other.ts": `export function build(): void {}

export function again(): void {
  build();
}
`,
    "src/notes.ts": `// build is mentioned in a comment only.
const note = "build";
export const NOTE = note;
`,
    "src/keep.ts": `export const helper = 2;

export function go(): void {
  helper;
}
`,
  });

const run = async (root: string, asking: Parameters<typeof planRename>[1]) => {
  const plan = await planRename(root, asking);
  const applied = await applyPlans(plan.plans);
  return { plan, applied };
};

describe("renaming across the project", () => {
  test("the definition, its uses, and the imports that name it all move", async () => {
    const root = work();
    const { plan, applied } = await run(root, {
      name: "build",
      to: "assemble",
      file: "src/build.ts",
      at: 0,
      members: false,
      scope: "",
    });

    expect(plan.error).toBe("");
    expect(plan.chosen?.file).toBe("src/build.ts");
    expect(applied.refused).toEqual([]);

    expect(read(root, "src/build.ts")).toContain("export function assemble(");
    expect(spelled(root, "src/build.ts", "build(")).toBe(false);

    const index = read(root, "src/index.ts");
    expect(index).toContain(
      `import { assemble, assemble as make, shape } from "./build";`,
    );
    expect(index).toContain(`import { build } from "./other";`);
    expect(index).toContain("assemble(shape());");

    // the file that declares its own `build` is left alone and named
    expect(read(root, "src/other.ts")).toContain(
      "export function build(): void {}",
    );
    expect(plan.notes.some((one) => one.file === "src/other.ts")).toBe(true);

    // a comment and a string are not spellings of the name
    expect(spelled(root, "src/notes.ts", "build")).toBe(true);
    expect(applied.written.some((one) => one.file === "src/notes.ts")).toBe(
      false,
    );
  });

  test("an aliased import keeps the local name the file chose", async () => {
    const root = work();
    const { applied } = await run(root, {
      name: "build",
      to: "assemble",
      file: "src/build.ts",
      at: 0,
      members: false,
      scope: "",
    });

    const index = read(root, "src/index.ts");
    expect(index).toContain("assemble as make");
    expect(index).toContain("make();");
    expect(applied.written.some((one) => one.file === "src/index.ts")).toBe(
      true,
    );
  });

  test("a shared name is refused until the file or the line is named", async () => {
    const root = project({
      "src/a.ts": "export function build(): void {}\nbuild();\n",
      "src/b.ts": "export function build(): void {}\nbuild();\n",
    });

    const shared = await planRename(root, {
      name: "build",
      to: "assemble",
      file: "",
      at: 0,
      members: false,
      scope: "",
    });

    expect(shared.error).toContain("is declared 2 times");
    expect(shared.notes.map((one) => one.file)).toEqual([
      "src/a.ts",
      "src/b.ts",
    ]);
    expect(await applyPlans(shared.plans)).toEqual({
      written: [],
      refused: [],
    });

    const picked = await planRename(root, {
      name: "build",
      to: "assemble",
      file: "src/b.ts",
      at: 0,
      members: false,
      scope: "",
    });

    expect(picked.error).toBe("");
    const written = await applyPlans(picked.plans);
    expect(written.written.map((one) => one.file)).toEqual(["src/b.ts"]);
    expect(read(root, "src/a.ts")).toContain("export function build(");
  });

  test("a word the language already spends is refused as a new name", async () => {
    const root = work();
    const plan = await planRename(root, {
      name: "build",
      to: "if",
      file: "src/build.ts",
      at: 0,
      members: false,
      scope: "",
    });

    expect(plan.error).toContain("a word the language already spends");
    expect(plan.plans).toEqual([]);
  });

  test("a name a file keeps to itself is rewritten in that file alone", async () => {
    const root = work();
    const { plan, applied } = await run(root, {
      name: "helper",
      to: "aid",
      file: "",
      at: 0,
      members: false,
      scope: "",
    });

    expect(plan.error).toContain("is declared 2 times");

    const chosen = await planRename(root, {
      name: "helper",
      to: "aid",
      file: "src/build.ts",
      at: 0,
      members: false,
      scope: "",
    });

    expect(chosen.error).toBe("");
    expect(chosen.scopeNote).toContain("keeps this name to itself");

    const written = await applyPlans(chosen.plans);
    expect(written.written.map((one) => one.file)).toEqual(["src/build.ts"]);
    expect(read(root, "src/build.ts")).toContain("const aid = 1;");
    expect(read(root, "src/keep.ts")).toContain("export const helper = 2;");
  });

  test("a definition nested in another reaches no further than that definition", async () => {
    const root = project({
      "src/a.ts": `export function outer(): void {
  const inner = 1;
  inner;
}

export function other(): void {
  const inner = 2;
  inner;
}
`,
    });

    const plan = await planRename(root, {
      name: "inner",
      to: "deep",
      file: "src/a.ts",
      at: 2,
      members: false,
      scope: "",
    });

    expect(plan.error).toBe("");
    expect(plan.chosen?.nested).toBe(true);

    const written = await applyPlans(plan.plans);
    expect(written.refused).toEqual([]);

    const text = read(root, "src/a.ts");
    expect(text).toContain("const deep = 1;");
    expect(text).toContain("const inner = 2;");
  });

  test("a member spelling waits for `members`, and a shorthand waits for a person", async () => {
    const root = project({
      "src/a.ts": `export const width = 1;

export function draw(shape: { width: number }): void {
  shape.width = width;
  const row = { width };
}
`,
    });

    const plain = await planRename(root, {
      name: "width",
      to: "breadth",
      file: "src/a.ts",
      at: 1,
      members: false,
      scope: "",
    });

    const first = await applyPlans(plain.plans);
    expect(first.written).toHaveLength(1);
    const after = read(root, "src/a.ts");
    expect(after).toContain("shape.width = breadth;");
    expect(after).toContain("const row = { width };");

    const held = plain.notes.filter((one) =>
      one.why.includes("property and a local"),
    );
    expect(held.length).toBeGreaterThan(0);

    const wide = await planRename(root, {
      name: "width",
      to: "depth",
      file: "src/a.ts",
      at: 3,
      members: true,
      scope: "",
    });

    const second = await applyPlans(wide.plans);
    expect(second.refused).toEqual([]);
    expect(read(root, "src/a.ts")).toContain("shape.depth");
  });

  test("a change that would leave a file parsing worse is refused", async () => {
    const root = project({ "src/a.ts": "export const a = 1;\n" });

    const broken = await applyPlans([
      {
        path: "src/a.ts",
        absolute: `${root}/src/a.ts`,
        language: "typescript",
        text: read(root, "src/a.ts"),
        edits: [edit(0, 19, "export const =", "a change that cannot parse")],
        sites: 1,
        note: "",
      },
    ]);

    expect(broken.written).toEqual([]);
    expect(broken.refused[0]?.error).toContain("no longer parses");
    expect(read(root, "src/a.ts")).toBe("export const a = 1;\n");
  });
});
