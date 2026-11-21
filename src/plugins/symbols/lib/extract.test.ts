import { describe, expect, test } from "bun:test";

import { parseWithinBudget, parserFor } from "../../core/lib/languages/runtime";
import { extract } from "./extract";
import type { SourceLanguage } from "../../core/lib/languages/languages";
import type { SymbolDef } from "../types";

async function readAs(
  language: SourceLanguage,
  source: string,
): Promise<ReturnType<typeof extract>> {
  const parser = await parserFor(language);
  expect(parser, `${language}: no grammar loaded`).not.toBeNull();
  const { tree, timedOut } = parseWithinBudget(parser!, source, 5_000);
  expect(timedOut, `${language}: the parse ran out of budget`).toBe(false);
  expect(tree, `${language}: the parse produced no tree`).not.toBeNull();
  return extract(tree!.rootNode, source, language);
}

const named = (
  out: Awaited<ReturnType<typeof readAs>>,
  name: string,
  kind?: SymbolDef["kind"],
): SymbolDef => {
  const found = out.symbols.filter(
    (symbol) =>
      symbol.name === name && (kind === undefined || symbol.kind === kind),
  );
  expect(
    found.length,
    `${name}${kind === undefined ? "" : ` (${kind})`}: ${String(found.length)} rows, expected one`,
  ).toBe(1);
  return found[0]!;
};

const TS_MODULE = `
import { resolve } from "node:path";
import type { PluginTool } from "../manifest";

export interface PanelSurface<State> {
  target: string;
  pick(row: Row): void;
}

const HIDDEN = 24;

export function pickRow(row: Row): void {}

export class Panel<State> {
  constructor(state: State) {}
  render(): void {}
}

const draw = (row: Row) => row.key;

export type Row = { key: string };

export function outer(): void {
  const helper = 1;
  function inner(): void {}
}
`;

describe("a TypeScript module", () => {
  test("each kind is named for what it is, and a member knows its thing", async () => {
    const out = await readAs("typescript", TS_MODULE);
    expect(named(out, "PanelSurface").kind).toBe("interface");
    expect(named(out, "target")).toMatchObject({
      kind: "field",
      parent: "PanelSurface",
    });
    expect(named(out, "pick").kind).toBe("method");
    expect(named(out, "pickRow")).toMatchObject({
      kind: "function",
      exported: true,
    });
    expect(named(out, "Panel")).toMatchObject({
      kind: "class",
      exported: true,
    });
    expect(named(out, "render")).toMatchObject({
      kind: "method",
      parent: "Panel",
    });
    expect(named(out, "HIDDEN").kind).toBe("constant");
    expect(named(out, "Row").kind).toBe("type");
  });

  test("a function written as a value is still one of the file's definitions", async () => {
    const out = await readAs("typescript", TS_MODULE);
    expect(named(out, "draw").kind).toBe("function");
  });

  test("a name bound inside a body is a local, and a nested definition is not", async () => {
    const out = await readAs("typescript", TS_MODULE);

    expect(out.symbols.some((symbol) => symbol.name === "helper")).toBe(false);
    expect(named(out, "inner").kind).toBe("function");
  });

  test("the signature is the declaration as it was written, at its own line", async () => {
    const out = await readAs("typescript", TS_MODULE);
    const panel = named(out, "Panel");
    expect(panel.signature).toBe("export class Panel<State> {");
    expect(panel.line).toBe(14);
    expect(panel.endLine).toBeGreaterThanOrEqual(17);
  });

  test("a type-only import is told apart from one that runs", async () => {
    const out = await readAs("typescript", TS_MODULE);
    const plain = out.imports.find(
      (clause) => clause.specifier === "node:path",
    )!;
    const typed = out.imports.find(
      (clause) => clause.specifier === "../manifest",
    )!;
    expect(plain.names).toContain("resolve");
    expect(plain.type_only).toBe(false);
    expect(typed.names).toContain("PluginTool");
    expect(typed.type_only).toBe(true);
  });
});

describe("the other grammars", () => {
  test("python: functions, a class and its methods", async () => {
    const out = await readAs(
      "python",
      `
import os
from pathlib import Path

HIDDEN = 24

def run(name: str) -> str:
    return name

class Panel:
    def render(self) -> None:
        pass
`,
    );
    expect(named(out, "run").kind).toBe("function");
    expect(named(out, "HIDDEN").kind).toBe("constant");
    expect(named(out, "Panel").kind).toBe("class");
    expect(named(out, "render")).toMatchObject({
      kind: "method",
      parent: "Panel",
    });
    expect(out.imports.map((clause) => clause.specifier)).toEqual(
      expect.arrayContaining(["os", "pathlib"]),
    );
  });

  test("go: a struct owns its fields, and no field is named twice", async () => {
    const out = await readAs(
      "go",
      `package symbols

import (
	"fmt"
	"os"
)

type Panel struct {
	name string
}

func (p Panel) render() {
	fmt.Println(p.name, os.Args)
}
`,
    );

    expect(named(out, "Panel")).toMatchObject({
      kind: "struct",
      exported: true,
    });
    expect(named(out, "name")).toMatchObject({
      kind: "field",
      parent: "Panel",
    });
    expect(named(out, "render").kind).toBe("method");
  });

  test("rust: a struct, its fields and an impl's methods", async () => {
    const out = await readAs(
      "rust",
      `use std::collections::HashMap;

pub struct Panel { name: String }

pub fn run(name: &str) -> String { name.to_string() }

impl Panel {
    pub fn render(&self) -> String { self.name.clone() }
}
`,
    );
    expect(named(out, "Panel", "struct")).toMatchObject({ exported: true });
    expect(named(out, "name")).toMatchObject({
      kind: "field",
      parent: "Panel",
    });
    expect(named(out, "run")).toMatchObject({
      kind: "function",
      exported: true,
    });

    expect(named(out, "Panel", "impl").parent).toBe("");
    expect(named(out, "render")).toMatchObject({
      kind: "method",
      parent: "Panel",
    });
  });

  test("ruby: a class owns the methods written with `def`", async () => {
    const out = await readAs(
      "ruby",
      `class Panel
  HIDDEN = 24

  def initialize(name)
    @name = name
  end

  def render
    @name
  end

  def self.pick(row)
    row
  end
end
`,
    );
    expect(named(out, "Panel").kind).toBe("class");
    expect(named(out, "initialize")).toMatchObject({
      kind: "method",
      parent: "Panel",
    });
    expect(named(out, "render")).toMatchObject({
      kind: "method",
      parent: "Panel",
    });

    expect(named(out, "pick")).toMatchObject({
      kind: "method",
      parent: "Panel",
    });
  });

  test("java: one row per member, and the constructor is the class's name", async () => {
    const out = await readAs(
      "java",
      `public class Panel {
    private final String name;

    public Panel(String name) { this.name = name; }

    public String render() { return name; }
}
`,
    );
    expect(named(out, "name")).toMatchObject({
      kind: "field",
      parent: "Panel",
    });
    expect(named(out, "Panel", "class").exported).toBe(true);
    expect(named(out, "Panel", "constructor")).toMatchObject({
      parent: "Panel",
      exported: true,
    });
    expect(named(out, "render").kind).toBe("method");
  });

  test("c++: the constructor is found by its name, since it has no return type", async () => {
    const out = await readAs(
      "cpp",
      `namespace app {

class Panel {
public:
    explicit Panel(std::string name) : name_(std::move(name)) {}
    std::string render() const { return name_; }

private:
    std::string name_;
};

}
`,
    );
    expect(named(out, "app").kind).toBe("namespace");
    expect(named(out, "Panel", "class")).toMatchObject({ parent: "app" });
    expect(named(out, "render")).toMatchObject({
      kind: "method",
      parent: "Panel",
    });
    expect(named(out, "name_")).toMatchObject({
      kind: "field",
      parent: "Panel",
    });

    const constructors = out.symbols.filter(
      (symbol) => symbol.kind === "constructor",
    );
    expect(constructors.length).toBe(1);
    expect(constructors[0]!.parent).toBe("Panel");
  });

  test("php: a class's property keeps its name without the sigil", async () => {
    const out = await readAs(
      "php",
      `<?php
class Panel
{
    private string $name;

    public function render(): string { return $this->name; }
}
`,
    );
    expect(named(out, "name")).toMatchObject({
      kind: "field",
      parent: "Panel",
    });
    expect(named(out, "render").kind).toBe("method");
  });

  test("a file with no declarations is read as one, and said to be one", async () => {
    const out = await readAs(
      "bash",
      `set -euo pipefail\nmu --help | head -3\n`,
    );
    expect(out.symbols.length).toBe(0);
    expect(out.partial).toBe(false);
  });
});

describe("the bounds of a read", () => {
  test("a file whose walk hit its cap is reported partial", async () => {
    const source = Array.from(
      { length: 700 },
      (_, at) => `export function f${String(at)}() {}`,
    ).join("\n");
    const out = await readAs("typescript", source);
    expect(out.partial).toBe(true);
    expect(out.symbols.length).toBeLessThan(700);
  });
});
