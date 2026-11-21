import { fakeDisk } from "../../../../test/disk";
import { describe, expect, test } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import { PLACE_MAX_CHARS } from "../constants";
import {
  filePlace,
  referenceInstructionOf,
  referenceKey,
  referencePanelRows,
  referencePreviewOf,
  referencesStatusText,
  symbolPanelRows,
  symbolPreviewOf,
} from "./panelRows";
import type { ReferenceRow, SymbolHit } from "../types";

type OptionRow = Extract<ComposerPanelRow, { kind: "option" }>;

const hit = (over: Partial<SymbolHit> = {}): SymbolHit => ({
  key: "src/plugins/symbols/lib/panelRows.ts:filePlace",
  path: "src/plugins/symbols/lib/panelRows.ts",
  files_touching: 2,
  symbol: {
    name: "filePlace",
    kind: "function",
    line: 41,
    endLine: 52,
    parent: "",
    exported: true,
    signature: "export function filePlace(path: string): string",
  },
  ...over,
});

describe("the file column", () => {
  test("a path that fits its column prints whole", () => {
    expect(filePlace("lib/index.ts")).toBe("lib/index.ts");
    expect(filePlace("lib/composer/rows.ts")).toBe("lib/composer/rows.ts");
  });

  test("a path too long for it loses its head folders and keeps its tail", () => {
    expect(
      filePlace("src/plugins/core/components/composer/panelActions.ts"),
    ).toBe("…/panelActions.ts");
    expect(filePlace("src/plugins/core/lib/composer/panelActions.ts", 30)).toBe(
      "…/lib/composer/panelActions.ts",
    );
  });

  test("it never prints more than the column can hold", () => {
    for (const path of [
      "src/plugins/core/components/composer/panelActions.ts",
      "test/fixtures/scenes/isolated-resource-loader-options.ts",
      "a/b/c/d/e/f/g/h/i/j/k/l/m/n/deep.ts",
      "src/plugins/symbols/very-long-module-name-for-a-file/index.ts",
    ]) {
      const place = filePlace(path);
      expect(place.length).toBeLessThanOrEqual(
        Math.max(PLACE_MAX_CHARS, path.split("/").at(-1)!.length),
      );
      expect(place.endsWith(path.split("/").at(-1)!)).toBe(true);
    }
  });

  test("a file name longer than the column drops the folders and is cut by the cell", () => {
    expect(
      filePlace("src/plugins/isolatedResourceLoaderOptionsForTheWindow.ts"),
    ).toBe("isolatedResourceLoaderOptionsForTheWindow.ts");
  });
});

const option = (row: ComposerPanelRow | undefined): OptionRow => {
  if (row === undefined || row.kind !== "option")
    throw new Error("the panel made a row that is not a list row");
  return row;
};

describe("the definition row", () => {
  test("it names no file, because the band beside the list does", () => {
    const row = option(symbolPanelRows([hit()])[0]);
    expect(row.place).toBeUndefined();
    expect(row.caption).toBeUndefined();
    expect(row.description).toBeUndefined();
    expect(
      [row.label, ...row.figures!.map((figure) => figure.text)].join(" "),
    ).not.toContain("/");
  });

  test("it still says the line it is declared on and how far it reaches", () => {
    const row = option(symbolPanelRows([hit()])[0]);
    expect(row.label).toBe("filePlace");
    expect(row.figures).toEqual([{ text: "L41" }, { icon: "hub", text: "2" }]);
  });

  test("a definition nothing reaches leaves its reach figure blank", () => {
    const row = option(symbolPanelRows([hit({ files_touching: 0 })])[0]);
    expect(row.figures![1]).toEqual({ text: "" });
  });
});

describe("the reference row", () => {
  const row: ReferenceRow = {
    file: "src/plugins/core/lib/composer/panelActions.ts",
    sites: 3,
    first: 88,
    roles: "call×2 import×1",
    through: "bare",
  };

  test("the file is the name and its folder is the place", () => {
    const made = option(referencePanelRows([row])[0]);
    expect(made.label).toBe("panelActions.ts");
    expect(made.place).toBe("…/core/lib/composer");
    expect(made.description).toBe("call×2 import×1");
  });

  test("it trails where to look first and how much is there", () => {
    const made = option(referencePanelRows([row])[0]);
    expect(made.figures).toEqual([{ text: "L88" }, { text: "3×" }]);

    expect(made.key).toBe(referenceKey(row.file));
    expect(made.key).not.toBe(row.file);
  });

  test("the ask it makes carries the file and the line, not the top of the file", () => {
    expect(referenceInstructionOf("pickComposerRow", row)).toBe(
      "Read src/plugins/core/lib/composer/panelActions.ts from line 88: a reference to `pickComposerRow` (call×2 import×1).",
    );
  });

  test("the status line states the scan's own figures", () => {
    const line = referencesStatusText(
      "runLog",
      "lib/ops.ts",
      {
        declared: null,
        others: [{ path: "other.ts", symbol: hit().symbol }],
        rows: [row],
        sites: 12,
        files: 4,
        candidates: 640,
        truncated: true,
      },
      "",
    );

    expect(line).toContain("`runLog` in lib/ops.ts");
    expect(line).toContain("12 sites");
    expect(line).toContain("4 files");
    expect(line).toContain("cut at the scan's cap");
    expect(line).toContain("1 definition of that name elsewhere");
  });
});

describe("the reference band", () => {
  test("it reads the file around the first site, and says which file", () => {
    const body = Array.from(
      { length: 400 },
      (_, at) => `use ${String(at + 1)}`,
    );
    const preview = referencePreviewOf(
      rootWithLines(body.join("\n"), "src/a/panelActions.ts"),
      "runLog",
      {
        file: "src/a/panelActions.ts",
        sites: 2,
        first: 300,
        roles: "call×2",
        through: "bare",
      },
    );
    expect(preview.path).toBe("src/a/panelActions.ts");
    expect(preview.lines).toContain("use 300");
    expect(preview.lines).not.toContain("use 1");
    expect(preview.note).toContain("src/a/panelActions.ts");
    expect(preview.note).toContain("first at line 300");
    expect(preview.note).toContain("2 sites here");
  });
});

describe("the preview band", () => {
  test("it names the file as a file, so the band knows what to colour", () => {
    const preview = symbolPreviewOf("/project", hit());
    expect(preview.path).toBe("src/plugins/symbols/lib/panelRows.ts");
    expect(preview.path).not.toContain(":");
  });

  test("it says where in that file the band stands", () => {
    const preview = symbolPreviewOf("/project", hit());
    expect(preview.note).toContain("src/plugins/symbols/lib/panelRows.ts");
    expect(preview.note).toContain("function filePlace");
    expect(preview.note).toContain("line 41 of 52");
    expect(preview.note).toContain("2 files reach it");
  });

  test("it reads the file around the declaration, not from its top", () => {
    const body = Array.from(
      { length: 600 },
      (_, at) => `line ${String(at + 1)}`,
    );
    const preview = symbolPreviewOf(
      rootWith(body.join("\n")),
      hit({ symbol: { ...hit().symbol, line: 400, endLine: 402 } }),
    );
    expect(preview.lines.some((line) => line === "line 399")).toBe(true);
    expect(preview.lines.some((line) => line === "line 401")).toBe(true);
    expect(preview.lines.some((line) => line === "line 12")).toBe(false);
  });
});

function rootWith(text: string): string {
  return rootWithLines(text, "src/plugins/symbols/lib/panelRows.ts");
}

function rootWithLines(text: string, path: string): string {
  const dir = fakeDisk.folder("mu-symbol-preview");
  const file = join(dir, path);
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, text);
  return dir;
}
