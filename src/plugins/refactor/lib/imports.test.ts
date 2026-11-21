import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import { project, read, rootOf } from "../test/project";
import {
  clauseCuts,
  importLineOf,
  importsOf,
  isRelative,
  keepsExtensions,
  relativeSpecifier,
  resolveModule,
  type ImportEntry,
} from "./imports";

const MODULE = `
import def, { a, b as bee, type T } from "./one";
import * as kit from "./two";
import "./side-effect.css";
export { c as d } from "./three";
export * from "./four";
export { kept };
`;

const LIST = `import { a, b, c } from "./one";`;

const clauseOf = async (
  source: string,
  at = 0,
): Promise<{ text: string; clause: ImportEntry }> => {
  const root = await rootOf(source);
  const clause = importsOf(root)[at] as ImportEntry;
  return { text: source, clause };
};

describe("the imports a file holds", () => {
  test("every binding is read, with the name it sees and the name it asks for", async () => {
    const entries = importsOf(await rootOf(MODULE));

    expect(entries.map((entry) => entry.source)).toEqual([
      "./one",
      "./two",
      "./side-effect.css",
      "./three",
      "./four",
    ]);

    expect(
      entries[0]?.bindings.map(
        (one) => `${one.kind}:${one.imported}:${one.local}`,
      ),
    ).toEqual(["default:default:def", "named:a:a", "named:b:bee", "named:T:T"]);

    expect(entries[1]?.bindings[0]?.kind).toBe("namespace");
    expect(entries[2]?.sideEffect).toBe(true);
    expect(entries[3]?.reexport).toBe(true);
    expect(entries[4]?.bindings[0]?.kind).toBe("star");
  });

  test("a local re-export holds no import, so it stands nowhere in the list", async () => {
    const entries = importsOf(await rootOf(MODULE));
    expect(entries.some((entry) => entry.source === "")).toBe(false);
  });

  test("a relative path is followed to the file, extension and index included", () => {
    const root = project({
      "src/a.ts": "export const a = 1;",
      "src/lib/index.ts": "export const b = 1;",
      "src/late.js": "export const c = 1;",
    });

    expect(resolveModule(join(root, "src/holder.ts"), "./a")).toBe(
      join(root, "src/a.ts"),
    );
    expect(resolveModule(join(root, "src/holder.ts"), "./lib")).toBe(
      join(root, "src/lib/index.ts"),
    );
    expect(resolveModule(join(root, "src/holder.ts"), "./late.js")).toBe(
      join(root, "src/late.js"),
    );
    expect(resolveModule(join(root, "src/holder.ts"), "./missing")).toBe("");
  });

  test("a specifier is written back in the style the file already writes in", () => {
    expect(
      relativeSpecifier("/root/src/a/x.ts", "/root/src/b/y.ts", false),
    ).toBe("../b/y");
    expect(
      relativeSpecifier("/root/src/a/x.ts", "/root/src/b/y.ts", true),
    ).toBe("../b/y.ts");
    expect(keepsExtensions(["./x.ts", "./y"])).toBe(true);
    expect(keepsExtensions(["./x", "./y"])).toBe(false);
    expect(isRelative("lodash")).toBe(false);
  });

  test("taking one name out of a list takes its comma too", async () => {
    const { text, clause } = await clauseOf(LIST);
    const of = (local: string) =>
      clause.bindings.find((one) => one.local === local)!;

    const cut = (...locals: string[]): string[] =>
      clauseCuts(text, clause, locals).map((place) =>
        text.slice(place.start, place.end),
      );

    expect(cut("a")).toEqual(["a, "]);
    expect(cut("b")).toEqual(["b, "]);
    expect(cut("c")).toEqual([", c"]);

    // a run of names standing together leaves with one separator
    expect(cut("a", "b")).toEqual(["a, b, "]);
    expect(cut("b", "c")).toEqual([", b, c"]);

    // the whole list going is the whole line's business, not the list's
    expect(cut("a", "b", "c")).toEqual([]);

    const rebuilt = importLineOf(
      [of("a"), of("c")].map((one) => ({ ...one, typeOnly: false })),
      "./b",
      '"',
    );
    expect(rebuilt).toBe('import { a, c } from "./b";');
  });

  test("a file a rewrite wrote reads back as source", () => {
    const root = project({ "src/a.ts": "export const a = 1;\n" });
    expect(read(root, "src/a.ts")).toBe("export const a = 1;\n");
  });
});
