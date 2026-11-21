import { describe, expect, test } from "bun:test";

import { rootOf } from "../test/project";
import {
  bareExportNames,
  declarationsOf,
  memberDeclarationsOf,
  nameSites,
} from "./sites";

const MODULE = `
import { build, draw as paint } from "./build";
import type { Shape } from "./shape";
import * as kit from "./kit";
import "./side-effect.css";
export { build as make } from "./build";

const HIDDEN = 24;

export function build(shape: Shape): void {
  const inner = 1;
  draw(inner);
  kit.pick(HIDDEN);
}

export class Panel {
  width = 10;
  draw(): void {
    this.width = this.width + 1;
  }
}

export type Shape = { width: number };

function draw(shape: Shape): void {
  const { width } = shape;
  const row = { width, HIDDEN };
}
`;

describe("the spellings of a name", () => {
  test("each spelling is typed by what it is", async () => {
    const root = await rootOf(MODULE);
    const roles = nameSites(root, "draw").map((site) => site.role);

    // the name the import asks for, a call, a class method, and the definition
    expect(roles).toEqual(["source", "use", "member", "declaration"]);
  });

  test("a definition's own name, and the shorthand that hides a local", async () => {
    const root = await rootOf(MODULE);

    const width = nameSites(root, "width");

    // a field, two member reads, an interface property, and two spellings that
    // name a property and a local at once
    expect(width.map((site) => site.role)).toEqual([
      "member",
      "member",
      "member",
      "member",
      "held",
      "held",
    ]);
  });

  test("the name an import brings in is told from the local an `as` chooses", async () => {
    const root = await rootOf(MODULE);

    expect(nameSites(root, "draw").map((site) => site.role)).toContain("use");
    const alias = nameSites(root, "paint");
    expect(alias.map((site) => site.role)).toEqual(["alias"]);

    const brought = nameSites(root, "build");
    expect(brought.map((site) => site.role)).toEqual([
      "source",
      "source",
      "declaration",
    ]);
  });

  test("a definition says whether the file hands it out, and whether it stands inside another", async () => {
    const root = await rootOf(MODULE);

    const exported = declarationsOf(root, "build")[0];
    expect(exported?.kind).toBe("function");
    expect(exported?.exported).toBe(true);
    expect(exported?.nested).toBe(false);

    const kept = declarationsOf(root, "HIDDEN")[0];
    expect(kept?.exported).toBe(false);
    expect(kept?.nested).toBe(false);

    const local = declarationsOf(root, "inner")[0];
    expect(local?.nested).toBe(true);
    expect(local?.scopeStart).toBeGreaterThan(0);

    const handed = declarationsOf(root, "kit")[0];
    expect(handed).toBeUndefined();
  });

  test("a bare `export { name }` counts as handing the name out", async () => {
    const root = await rootOf("const HIDDEN = 24;\nexport { HIDDEN };\n");

    expect(bareExportNames(root)).toEqual(["HIDDEN"]);
    expect(declarationsOf(root, "HIDDEN")[0]?.exported).toBe(true);

    // a re-export names another module's definition, not one of this file's
    const elsewhere = await rootOf(MODULE);
    expect(bareExportNames(elsewhere)).toEqual([]);
  });

  test("a method and a field are member definitions", async () => {
    const root = await rootOf(MODULE);

    expect(memberDeclarationsOf(root, "draw").map((site) => site.line)).toEqual(
      [18],
    );
    expect(
      memberDeclarationsOf(root, "width").map((site) => site.line),
    ).toEqual([17, 23]);
  });
});
