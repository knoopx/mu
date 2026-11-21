import { describe, expect, test } from "bun:test";

import { emptyIndex } from "./index";
import { kindCounts, nameCrowd, searchSymbols, symbolScore } from "./search";
import type { SymbolDef, SymbolHit, SymbolIndex, SymbolKind } from "../types";

const def = (
  name: string,
  kind: SymbolKind,
  over: Partial<SymbolDef> = {},
): SymbolDef => ({
  kind,
  name,
  line: 1,
  endLine: 1,
  parent: "",
  exported: false,
  signature: `${kind} ${name}`,
  ...over,
});

const hit = (
  path: string,
  symbol: SymbolDef,
  files_touching = 0,
): SymbolHit => ({
  key: `${path}:${symbol.kind}:${symbol.name}:${String(symbol.line)}`,
  path,
  symbol,
  files_touching,
});

const indexWith = (symbols: SymbolHit[]): SymbolIndex => ({
  ...emptyIndex("/project"),
  symbols,
});

const names = (index: SymbolIndex, query: string, limit = 50): string[] =>
  searchSymbols(index, { name: query, kind: "", file: "" }, limit).hits.map(
    (found) => `${found.path}:${found.symbol.name}`,
  );

describe("ranking a definition", () => {
  const index = indexWith([
    hit("src/run.ts", def("run", "function"), 1),
    hit("src/runner.ts", def("runner", "function"), 9),
    hit("src/legacy.ts", def("run", "function"), 0),
  ]);

  test("an exact name beats a name that merely starts with the query", () => {
    expect(names(index, "run")[0]).toBe("src/run.ts:run");
  });

  test("the reach figure decides between two definitions with one name", () => {
    const pair = indexWith([
      hit("a.ts", def("run", "function"), 0),
      hit("b.ts", def("run", "function"), 6),
    ]);
    expect(names(pair, "run")[0]).toBe("b.ts:run");
  });

  test("a definition a language marks visible outranks one it does not", () => {
    const pair = indexWith([
      hit("a.ts", def("run", "function"), 1),
      hit("b.ts", def("run", "function", { exported: true }), 1),
    ]);
    expect(names(pair, "run")[0]).toBe("b.ts:run");
  });

  test("a helper nested in a thing ranks below the top-level one", () => {
    const pair = indexWith([
      hit("a.ts", def("run", "function", { parent: "Thing" }), 3),
      hit("b.ts", def("run", "function"), 3),
    ]);
    expect(names(pair, "run")[0]).toBe("b.ts:run");
  });

  test("a test file's definition ranks below the one it tests", () => {
    const pair = indexWith([
      hit("src/run.test.ts", def("run", "function"), 1),
      hit("src/run.ts", def("run", "function"), 1),
    ]);
    expect(names(pair, "run")[0]).toBe("src/run.ts:run");
  });

  test("a query that is not in the name scores nothing", () => {
    expect(
      symbolScore("frob", hit("a.ts", def("run", "function"), 4)),
    ).toBeLessThan(0);
  });

  test("a long query still finds the name it is the front of", () => {
    const pair = indexWith([
      hit("src/a.ts", def("isolatedResourceLoaderOptions", "constant"), 0),
      hit("src/b.ts", def("run", "function"), 9),
    ]);
    expect(names(pair, "isolatedResourceLoaderOptions")).toEqual([
      "src/a.ts:isolatedResourceLoaderOptions",
    ]);
  });

  test("a long query ranks the name it is the front of above a name that only holds it", () => {
    const pair = indexWith([
      hit("src/a.ts", def("useRunnerThing", "function"), 9),
      hit("src/b.ts", def("RunnerThing", "class"), 1),
    ]);
    expect(names(pair, "useRunner")[0]).toBe("src/a.ts:useRunnerThing");
  });
});

describe("filtering and counting", () => {
  const index = indexWith([
    hit("src/plugins/vcs/lib/ops.ts", def("runLog", "function"), 4),
    hit("src/plugins/vcs/lib/ops.ts", def("runLog", "variable"), 0),
    hit("src/plugins/vcs/hooks/useRun.ts", def("useRun", "function"), 2),
    hit("src/fuzzy.ts", def("fuzzyMatch", "function"), 20),
  ]);

  test("a kind filter keeps one kind and says what it matched", () => {
    const found = searchSymbols(
      index,
      { name: "", kind: "function", file: "" },
      50,
    );
    expect(found.matched).toBe(3);
    expect(found.hits.every((one) => one.symbol.kind === "function")).toBe(
      true,
    );
  });

  test("a file filter reads a folder, and is not case-sensitive", () => {
    const found = searchSymbols(
      index,
      { name: "", kind: "", file: "src/plugins/VCS" },
      50,
    );
    expect(found.matched).toBe(3);
  });

  test("the limit bounds the rows and `kept` counts what fell past it", () => {
    const found = searchSymbols(index, { name: "", kind: "", file: "" }, 2);
    expect(found.hits.length).toBe(2);
    expect(found.kept).toBe(2);
    expect(found.matched).toBe(4);
  });

  test("an empty query keeps every definition", () => {
    expect(
      searchSymbols(index, { name: "", kind: "", file: "" }, 50).matched,
    ).toBe(4);
  });
});

describe("what a shared name means", () => {
  const index = indexWith([
    hit("a.ts", def("run", "function")),
    hit("b.ts", def("run", "function")),
    hit("c.ts", def("runner", "function")),
  ]);

  test("the crowd counts definitions with that exact name, not mentions", () => {
    expect(nameCrowd(index, "run")).toBe(2);
    expect(nameCrowd(index, "runner")).toBe(1);
    expect(nameCrowd(index, "")).toBe(0);
  });
});

describe("the tally a kind line is made of", () => {
  test("kinds are counted, most common first, and named in order when tied", () => {
    expect(
      kindCounts([
        "function",
        "function",
        "function",
        "class",
        "interface",
        "class",
      ]),
    ).toEqual([
      { kind: "function", count: 3 },
      { kind: "class", count: 2 },
      { kind: "interface", count: 1 },
    ]);
  });
});
