import { afterEach, describe, expect, test } from "bun:test";
import { useRef, type JSX } from "react";
import {
  DIFF_ROW_HEIGHT,
  DIFF_ROW_INSET,
  type FileChange,
} from "adwaita-gpuix";
import type { PublicInstance } from "@gpuix/react";
import { releaseAll, stage, type Screen } from "../../../../test/harness";
import { logRow, plates } from "../../../../test/stage/log";
import {
  FILE_DIFF_PATH,
  VCS_FILE_DIFF_ITEM,
} from "../../../../test/fixtures/vcs";
import { toolCallFixture } from "../../../../test/fixtures/tool";
import { VCS_FILE_DIFF_TOOL } from "../constants";
import type { VcsFileDiffDetails } from "../types";
import {
  FilePreviewPane,
  type PanelFileState,
} from "../components/FilePreviewPane";
import { usePanelChrome } from "../../core/lib/composer/chrome";
import { MAX_PATCH_ROWS } from "../../core/lib/agent/patchView";
import { HAIRLINE } from "../../core/lib/ui/tokens";

afterEach(releaseAll);

const bars = (screen: Screen) =>
  screen
    .every("div")
    .map((element) => ({ element, box: screen.boundsOf(element) }))
    .filter(
      ({ box }) => box !== null && Math.round(box.height) === DIFF_ROW_HEIGHT,
    )
    .map(({ element, box }) => ({ ...box!, element }))
    .sort((a, b) => a.y - b.y);

const barOf = (screen: Screen, needle: string) => {
  for (const ink of screen.inkOf(needle)) {
    let id: number | null = ink.element.parentId;
    for (let steps = 0; id !== null && steps < 10; steps += 1) {
      const element = screen.renderer.getElement(id);
      if (element === undefined) break;
      const box = screen.boundsOf(element);
      if (box !== null && Math.round(box.height) === DIFF_ROW_HEIGHT)
        return { ...box, element };
      id = element.parentId;
    }
  }
  throw new Error(`no diff row drawn for ${JSON.stringify(needle)}`);
};

const runsOf = (screen: Screen, root: number) => {
  const out: { text: string; x: number; width: number }[] = [];
  const walk = (id: number): void => {
    const element = screen.renderer.getElement(id);
    if (element === undefined) return;
    if (element.text !== null && element.text !== "") {
      const box = screen.boundsOf(element);
      if (box !== null)
        out.push({ text: element.text, x: box.x, width: box.width });
    }
    for (const child of element.children) walk(child);
  };
  walk(root);
  return out.sort((a, b) => a.x - b.x);
};

const platesHolding = (screen: Screen, root: number) => {
  const painted = new Map(
    plates(screen).map((plate) => [plate.element.id, plate]),
  );
  const around: ReturnType<typeof plates> = [];
  for (let id: number | null = root; id !== null; ) {
    const element = screen.renderer.getElement(id);
    if (element === undefined) break;
    const plate = painted.get(element.id);
    if (plate !== undefined) around.push(plate);
    id = element.parentId;
  }
  return around;
};

describe("the patch card in the log", () => {
  test("every row of the patch is the width of the card, not of its own text", async () => {
    const screen = await logRow(VCS_FILE_DIFF_ITEM);
    const drawn = bars(screen);

    expect(drawn.length).toBeGreaterThanOrEqual(MAX_PATCH_ROWS);

    expect(new Set(drawn.map((bar) => Math.round(bar.width))).size).toBe(1);

    expect(
      new Set(drawn.map((bar) => Math.round(bar.x + bar.width))).size,
    ).toBe(1);
  });

  test("no bar of the patch runs past the card that holds it", async () => {
    const screen = await logRow(VCS_FILE_DIFF_ITEM);
    const drawn = bars(screen);

    const card = platesHolding(screen, drawn[0]!.element.id).sort(
      (a, b) => b.width - a.width,
    )[0]!;
    for (const bar of drawn) {
      expect(bar.x).toBeGreaterThanOrEqual(card.x - 0.5);
      expect(bar.x + bar.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    }
  });

  test("a file row's counts stand at its end, clear of the path", async () => {
    const screen = await logRow(VCS_FILE_DIFF_ITEM);

    const row = barOf(screen, FILE_DIFF_PATH);
    const runs = runsOf(screen, row.element.id);
    const figure = runs.find((run) => /^\+\d+\s−\d+$/.test(run.text));
    const path = runs.find((run) => run.text.includes(FILE_DIFF_PATH));

    expect(figure).toBeDefined();
    expect(path).toBeDefined();
    expect(figure!.x).toBeGreaterThan(path!.x + path!.width);

    expect(figure!.x + figure!.width).toBeLessThanOrEqual(
      row.x + row.width + 0.5,
    );
    expect(figure!.x + figure!.width).toBeGreaterThanOrEqual(
      row.x + row.width - DIFF_ROW_INSET - 1,
    );

    expect(figure!.x).toBeGreaterThan(row.x + row.width / 2);
  });
});

const LONG =
  "- **Every banner block titles itself**, so the screen reads as named parts rather than one pile of figures: `changes` opens with **Changes** and its total, `activity` with **Activity**, and `header` with the folder's own name";
const TREE_PATCH = [
  "diff --git a/AGENTS.md b/AGENTS.md",
  "@@ -211,7 +211,7 @@ ## Notes",
  LONG,
  "+ The trend line belongs to the folder line, not to the grid below it (it is the same answer the heatmap then spells out day by day)",
  "diff --git a/src/plugins/core/components/BannerBlocks.tsx b/src/plugins/core/components/BannerBlocks.tsx",
  "@@ -91,68 +91,66 @@ function BannerHeader",
  '- <div style={{ display: "flex", flexDirection: "row", alignItems: "baseline", gap: t.space.lg, width: "100%" }}>',
  '+ <div style={centerRow(t.space.lg, { width: "100%" })}>',
].join("\n");

const TREE_DIFF_ITEM = toolCallFixture(
  "call-vcs-tree-diff",
  VCS_FILE_DIFF_TOOL,
  { path: "*", from: "@-", to: "@" },
  "ok",
  "AGENTS.md  +1 -1\nBannerBlocks.tsx  +56 -58",
  {
    details: {
      from: "@-",
      to: "@",
      path: "*",
      from_git: "1a7ce90b4f22",
      from_change: "vkvyrlskqkpu",
      to_git: "8c1f4ba20d7e",
      to_change: "msrwzmxunmvy",
      status: "ok",
      diff_line_count: TREE_PATCH.split("\n").length,
      diff: TREE_PATCH,
      error: "",
    } satisfies VcsFileDiffDetails,
  },
);

describe("a patch wider than the log", () => {
  test("its rows stop at the card's edge, whatever a line of it says", async () => {
    const screen = await logRow(TREE_DIFF_ITEM);
    const drawn = bars(screen);

    expect(drawn.length).toBeGreaterThanOrEqual(6);
    expect(new Set(drawn.map((bar) => Math.round(bar.width))).size).toBe(1);

    const card = platesHolding(screen, drawn[0]!.element.id).sort(
      (a, b) => b.width - a.width,
    )[0]!;
    for (const bar of drawn) {
      expect(bar.x).toBeGreaterThanOrEqual(card.x - 0.5);
      expect(bar.x + bar.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    }
  });
});

const WIDE =
  "+ const bannerBlockTitlesItself = `${name} / ${language} / ${licence}`; // the facts ride under the name, not beside it";
const PATCH = [
  "@@ -211,7 +211,7 @@ ## Notes",
  "- **Every banner block titles itself**, so the screen reads as named parts",
  WIDE,
  "@@ -32,7 +32,7 @@",
  WIDE.replace("+", "-"),
].join("\n");

const FILES: FileChange[] = [
  {
    status: "M",
    path: "src/plugins/core/components/BannerBlocks.tsx",
    insertions: 56,
    deletions: 58,
  },
];

function PreviewScene(): JSX.Element {
  const s = usePanelChrome();
  const fileListRef = useRef<PublicInstance | null>(null);
  const diffRef = useRef<PublicInstance | null>(null);
  const state: PanelFileState = {
    files: FILES,
    fileSel: 0,
    focus: "files",
    fileListRef,
    diffRef,
    patch: PATCH,
    selectFile: () => undefined,
  };
  return (
    <div
      style={{
        width: 700,
        height: 460,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <FilePreviewPane
        state={state}
        image={null}
        emptyText="No files in this change"
      />
    </div>
  );
}

const paneRule = (screen: Screen) => {
  const rules = screen
    .every("div")
    .map((element) => ({ element, box: screen.boundsOf(element) }))
    .filter(({ box }) => box !== null && Math.round(box.height) === HAIRLINE)
    .map(({ box }) => box!)
    .sort((a, b) => b.width - a.width);
  expect(rules.length).toBeGreaterThan(0);
  return rules[0]!;
};

describe("the change panel's preview", () => {
  test("its rows are one width, and none of them leaves the pane", async () => {
    const screen = await stage(<PreviewScene />, { width: 700, height: 460 });
    const drawn = bars(screen);

    expect(drawn).toHaveLength(5);
    expect(new Set(drawn.map((bar) => Math.round(bar.width))).size).toBe(1);
    const rule = paneRule(screen);
    for (const bar of drawn) {
      expect(bar.x).toBeGreaterThanOrEqual(rule.x - 0.5);
      expect(bar.x + bar.width).toBeLessThanOrEqual(rule.x + rule.width + 0.5);
    }

    const right = rule.x + rule.width;
    for (const entry of screen.inkOf("const bannerBlockTitlesItself"))
      expect(entry.x + entry.width).toBeLessThanOrEqual(right + 0.5);
  });
});
