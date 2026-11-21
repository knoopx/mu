import { afterEach, describe, expect, test } from "bun:test";
import { stubSourceTree } from "../../../../test/fixtures/filetree";
import { releaseAll, type Screen } from "../../../../test/harness";
import { composerScene, hintWords } from "../../../../test/stage/composer";
import { pickMode } from "../../core/lib/composer/mode";

afterEach(releaseAll);

function stageProject(): string {
  const files: [string, string][] = [
    [
      "src/plugins/core/components/composer/panelActions.ts",
      "export interface ComposerPanelRow {\n  key: string;\n}\n\nexport function pickComposerRow(row: ComposerPanelRow, intent: string): void {\n  void row;\n  void intent;\n}\n\nexport const isolatedResourceLoaderOptionsForThisWindow = {\n  cwd: process.cwd(),\n};\n",
    ],
    [
      "src/plugins/core/screens/Chat.tsx",
      'import { pickComposerRow } from "../../core/components/composer/panelActions";\n\nexport function sendComposer(row: { key: string }): void {\n  pickComposerRow(row, "commit");\n}\n',
    ],
    [
      "src/plugins/core/components/composer/Composer.tsx",
      "export function composerPanelRows(height: number): number {\n  return Math.max(1, Math.floor(height / 24));\n}\n\nexport const previewLinesOf = (lines: string[]): string[] => lines;\n",
    ],
    [
      "src/plugins/symbols/lib/panelRows.ts",
      'export function symbolPanelRows(hits: readonly unknown[]): unknown[] {\n  return hits.map((hit) => ({ kind: "option", hit }));\n}\n',
    ],
    [
      "src/plugins/symbols/lib/index.ts",
      "export function buildIndex(cwd: string): string {\n  return cwd;\n}\n",
    ],
  ];
  return stubSourceTree(Object.fromEntries(files));
}

const codeLeft = (screen: Screen): number => {
  const code = screen.every("code")[0];
  const bounds = code === undefined ? null : screen.boundsOf(code);
  expect(bounds, "the panel shows no code band").not.toBeNull();
  return bounds!.x;
};

const listInk = (screen: Screen) =>
  screen.inkOf("").filter((entry) => entry.x < codeLeft(screen));

const lineFigures = (screen: Screen) =>
  listInk(screen).filter((entry) => /^L\d+$/.test(entry.text));

const definitions = async (query = "") =>
  composerScene({
    mode: pickMode("symbols", query),
    value: query,
    cwd: stageProject(),
  });

describe("the definition list", () => {
  test("a row's figures stand inside the list, never under the code band", async () => {
    const screen = await definitions();
    const edge = codeLeft(screen);
    const figures = lineFigures(screen);

    expect(figures.length).toBeGreaterThanOrEqual(6);
    expect(screen.says("isolatedResourceLoaderOptionsForThisWindow")).toBe(
      true,
    );
    for (const figure of figures) {
      expect(figure.x + figure.width).toBeLessThanOrEqual(edge);
    }
  });

  test("a row says nothing about its file, and the band says the path in full", async () => {
    const screen = await definitions("pickComposer");
    const words = listInk(screen).map((entry) => entry.text);
    expect(words).toContain("pickComposerRow");

    for (const word of words) expect(word).not.toMatch(/\/|\.(ts|tsx)$/);
    expect(screen.says("…/composer")).toBe(false);

    expect(
      screen.says(
        "src/plugins/core/components/composer/panelActions.ts · function pickComposerRow",
      ),
    ).toBe(true);
  });

  test("the band is handed the picked row's file, by name", async () => {
    const screen = await definitions("pickComposer");

    const code = screen.every("code")[0]!;
    expect(code.customProps?.path).toBe(
      "src/plugins/core/components/composer/panelActions.ts",
    );

    expect(
      screen
        .inkOf("")
        .map((entry) => entry.text)
        .some((text) => text.includes("line 5 of 8")),
    ).toBe(true);
  });

  test("the hint line prints the panel's own keys beside the composer's", async () => {
    const hints = hintWords(await definitions()).join(" ");

    expect(hints).toContain("Read");
    expect(hints).toContain("Close");
    expect(hints).toContain("Refs");
    expect(hints).toContain("File");
  });
});

describe("the references level", () => {
  test("ctrl-r turns the definition list into the files that name it", async () => {
    const screen = await definitions("pickComposer");
    expect(screen.says("pickComposerRow")).toBe(true);

    await screen.press("ctrl-r");

    expect(screen.says("Chat.tsx")).toBe(true);
    expect(screen.says("panelActions.ts")).toBe(true);
    expect(screen.says("…/plugins/core/screens")).toBe(true);
    expect(screen.says("2×")).toBe(true);

    expect(
      listInk(screen)
        .map((entry) => entry.text)
        .some((text) => text.includes("3 sites") && text.includes("2 files")),
    ).toBe(true);
    const hints = hintWords(screen).join(" ");
    expect(hints).toContain("Back");
    expect(hints).not.toContain("Refs");
  });

  test("the band reads a reference row's own file, where the name is used", async () => {
    const screen = await definitions("pickComposer");
    await screen.press("ctrl-r");
    await screen.press("down");

    const notes = screen
      .inkOf("")
      .filter((entry) => entry.x >= codeLeft(screen))
      .map((entry) => entry.text);
    expect(
      notes.some(
        (text) =>
          text.includes("references to pickComposerRow") &&
          text.includes("first at line"),
      ),
    ).toBe(true);
  });

  test("backspace comes back out of the level and leaves the filter clear", async () => {
    const screen = await definitions("pickComposer");
    await screen.press("ctrl-r");
    expect(screen.says("Chat.tsx")).toBe(true);

    await screen.press("backspace");

    expect(screen.says("Chat.tsx")).toBe(false);
    expect(screen.says("sendComposer")).toBe(true);
    expect(hintWords(screen).join(" ")).toContain("Refs");
  });

  test("the file level lists one file's definitions, and backspace leaves it", async () => {
    const screen = await definitions("pickComposer");
    await screen.press("ctrl-o");

    expect(screen.says("ComposerPanelRow")).toBe(true);
    expect(screen.says("sendComposer")).toBe(false);
    expect(hintWords(screen).join(" ")).not.toContain("File");

    await screen.press("backspace");
    expect(screen.says("sendComposer")).toBe(true);
  });
});
