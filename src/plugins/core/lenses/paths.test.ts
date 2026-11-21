import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../lib/lenses/command";
import { pathsLens } from "./paths";
import type { LensInput } from "../lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const LIB = [
  "call.ts",
  "command.test.ts",
  "command.ts",
  "engine.test.ts",
  "engine.ts",
  "grammar.ts",
  "lenses",
  "match.ts",
  "rules.ts",
  "segment.test.ts",
  "segment.ts",
  "text.ts",
].join("\n");

const TWO = [
  "src/plugins/lenses/components:",
  "LensRows.tsx",
  "TestRunRows.tsx",
  "",
  "src/plugins/lenses/lib:",
  "call.ts",
  "engine.ts",
  "lenses",
  "segment.ts",
].join("\n");

const FIND = [
  "src/plugins/lenses/lib/lenses/search.test.ts",
  "src/plugins/lenses/lib/lenses/patch.test.ts",
  "src/plugins/lenses/lib/segment.test.ts",
  "src/plugins/lenses/lib/rules/listed.test.ts",
].join("\n");

const SEARCHED = [
  "src/plugins/lenses/lib/engine.ts",
  "src/plugins/lenses/lib/engine.test.ts",
].join("\n");

const listingOf = (command: string, text: string) => {
  const read = pathsLens.read(input(command, text));
  const block = read?.blocks[0];
  if (block?.kind !== "tree") throw new Error("expected a folder listing");
  return { read, block };
};

describe("a list of paths", () => {
  test("a listing of one folder puts the folder back in front of the names", () => {
    const { read, block } = listingOf("ls src/plugins/lenses/lib", LIB);

    expect(read?.caption).toBe("12 entries");
    expect(block.entries).toHaveLength(12);

    expect(block.entries[4]?.name).toBe("engine.ts");
    expect(block.entries[4]?.path).toBe("src/plugins/lenses/lib/engine.ts");
  });

  test("a listing of two folders takes the folder from the line it wrote over its entries", () => {
    const { read, block } = listingOf(
      "ls src/plugins/lenses/lib src/plugins/lenses/components",
      TWO,
    );

    expect(read?.caption).toBe("6 entries");
    expect(block.entries[0]?.name).toBe("LensRows.tsx");
    expect(block.entries[0]?.path).toBe(
      "src/plugins/lenses/components/LensRows.tsx",
    );
    expect(block.entries[3]?.path).toBe("src/plugins/lenses/lib/engine.ts");
  });

  test("find writes the whole path itself, so nothing is added to it", () => {
    const { read, block } = listingOf(
      "find src/plugins/lenses -name '*.test.ts'",
      FIND,
    );

    expect(read?.caption).toBe("4 entries");
    expect(block.entries[0]?.path).toBe(
      "src/plugins/lenses/lib/lenses/search.test.ts",
    );
  });

  test("a search asked for names rather than lines answers with paths", () => {
    const command = 'grep -rl "lensOutputOf" src';
    expect(pathsLens.match(input(command, SEARCHED))).toBeGreaterThan(0.7);

    const { block } = listingOf(command, SEARCHED);
    expect(block.entries[0]?.path).toBe("src/plugins/lenses/lib/engine.ts");
  });

  test("a folder is marked, and the count of them rides the header", () => {
    const { read, block } = listingOf(
      "ls -d src/plugins/*/",
      "src/plugins/core/\nsrc/plugins/lenses/\nsrc/plugins/vcs/\n",
    );

    expect(read?.caption).toBe("3 entries · 3 dirs");
    expect(block.entries[0]?.name).toBe("src/plugins/core");

    expect(block.entries[0]?.type).toBe("dir");

    expect(block.entries[0]?.path).toBe("");
  });

  test("a name that states no type claims none", () => {
    const { block } = listingOf("ls src/plugins/lenses/lib", LIB);

    expect(block.entries[4]?.type).toBe("file");

    expect(block.entries[6]?.name).toBe("lenses");
    expect(block.entries[6]?.type).toBe("");
  });

  test("an entry the answer cannot locate stays text", () => {
    const { read, block } = listingOf(
      "ls src/plugins/lenses && ls src/plugins/lenses/lib",
      LIB,
    );

    expect(read?.caption).toBe("12 entries");
    expect(block.entries[4]?.path).toBe("");
  });

  test("the budget says which names did not stand", () => {
    const many = Array.from(
      { length: 40 },
      (_, index) => `file${String(index)}.ts`,
    ).join("\n");
    const { read, block } = listingOf("ls src", many);

    expect(read?.caption).toBe("40 entries");
    expect(block.entries).toHaveLength(24);
    expect(block.hidden).toBe(16);

    expect(read?.caption ?? "").not.toInclude("not shown");
  });

  test("what is not a list of paths stays the answer's own text", () => {
    expect(
      pathsLens.match(
        input(
          "ls -la state/",
          "total 4\ndrwxr-xr-x 1 knoopx users  26 sep 13 03:54 .",
        ),
      ),
    ).toBe(0);

    expect(
      pathsLens.match(
        input("cat manifest.txt", "src/a.ts\nsrc/b.ts\nsrc/c.ts"),
      ),
    ).toBe(0);

    expect(
      pathsLens.match(
        input(
          "find src -name .fallow -exec trash {} ;",
          "find: 'src/plugins/core/.fallow': No such file or directory",
        ),
      ),
    ).toBe(0);
  });
});
