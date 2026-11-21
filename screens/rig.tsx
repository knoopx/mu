// The staged project stands in for this folder before any of the app's own
// modules are loaded, so every panel that reads files reads the fixture.
import "../test/fixtures/stagedProject";
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { releaseAll, type Screen, type StageOptions } from "../test/harness";
import { chatWindow, type WindowScene } from "../test/stage/window";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import {
  imageViewer,
  viewPicture,
} from "../src/plugins/core/lib/ui/imageViewer";
import { askStore } from "../src/plugins/interaction/lib/store";

import { runQuery } from "../src/plugins/duckdb/lib/query";
import { planOf } from "../src/plugins/planning/lib/steps";
import { skillBandRows } from "../src/plugins/skills/test/skills";
import { SESSION_ITEMS } from "../src/plugins/core/test/fixtures/photo-strip";
import { AGENT_JOB_ITEMS } from "../src/plugins/core/test/fixtures/agent-jobs";
import { HISTORY_ITEMS } from "../src/plugins/core/test/fixtures/history-tree";
import { CODEMODE_ITEMS } from "../src/plugins/core/test/fixtures/codemode-run";
import { DOCUMENT_ITEMS } from "../src/plugins/core/test/fixtures/documents";
import { SQL_LAB_ITEMS } from "../src/plugins/duckdb/test/fixtures/sql-lab";
import { PAGE_READ_ITEMS } from "../src/plugins/web-fetch/test/fixtures/page-read";
import { COMMAND_LENSES_ITEMS } from "../src/plugins/lenses/test/fixtures/command-lenses";
import { CHANGE_STACK_ITEMS } from "../src/plugins/vcs/test/fixtures/change-stack";
import { PROJECT_SWITCH_ITEMS } from "../src/plugins/projects/test/fixtures/project-switch";
import { PLUGIN_LIST_ITEMS } from "../src/plugins/core/test/fixtures/plugin-list";
import { SNAPCOMPACT_ITEMS } from "../src/plugins/snapcompact/test/fixtures/snapcompact";
import {
  EDIT_FIGURE,
  MARKDOWN_PAGE_ITEMS,
  RELEASE_EDITS,
  RELEASE_NOTES,
} from "../src/plugins/markdown/test/fixtures/markdown-page";
import { SYMBOL_JUMP_ITEMS } from "../src/plugins/symbols/test/fixtures/symbol-jump";

import { THEME_ITEMS } from "../src/plugins/core/test/fixtures/looks-rules";
import { ACCENT_ITEMS } from "../src/plugins/core/test/fixtures/looks-accent";
import {
  guardrailsScene,
  PANEL_RULES,
  stubGuardrails,
} from "../test/fixtures/guardrails";
import {
  SESSION_TREE_FIXTURE,
  SESSION_TREE_LEAF_ID,
} from "../test/fixtures/tree";
import { stubProjectFolders } from "../test/fixtures/projects";
import {
  holdMemoryRows,
  MEMORY_SHOWCASE_RECORDS,
} from "../test/fixtures/memories";
import { ASK_FORK_QUESTIONS } from "../src/plugins/interaction/test/fixtures/ask-fork";
import { PROMPT_TEMPLATES } from "../test/fixtures/project";
import { STACK_REPO } from "../test/fixtures/repo";
import { WASM_SEARCH_ITEM } from "../src/plugins/web-search/test/fixtures/web-search";
import { TOOLSET_LIST_ITEM } from "../test/fixtures/toolsets";
import {
  HF_FETCH_ITEM,
  HF_SEARCH_ITEM,
  NPM_PACKAGE_ITEM,
  NPM_SEARCH_ITEM,
} from "../test/fixtures/hub";
import { HISTORY_ITEM, TABS_ITEM } from "../test/fixtures/browser";
import { TYPESCRIPT_ITEMS } from "../src/plugins/typescript/test/fixtures/checked-write";

stubProjectFolders();
import { BANNER_REPO } from "../test/fixtures/bannerRepo";
import { CHART_ITEM, RUN_FIGURE, RUN_ITEM } from "../test/fixtures/chart";
import {
  PLAN_LATER_ITEM,
  PLAN_LATER_PARAMS,
  PLAN_OPEN_ITEM,
  PLAN_OPEN_PARAMS,
} from "../test/fixtures/plan";
import {
  GITHUB_REPO_ITEM,
  GITHUB_PR_ITEM,
  GITHUB_FILE_ITEM,
} from "../test/fixtures/github";
import {
  QUALITY_COMPLEXITY_ITEM,
  QUALITY_DUPES_ITEM,
} from "../test/fixtures/quality";
import { answer, ran, usage, userTurn } from "../test/fixtures/turn";
import type { TranscriptItem } from "../src/plugins/core/lib/agent/transcriptState";

afterEach(() => {
  imageViewer.close();
  askStore.cancel();
  releaseAll();
});

export const SCREENS_DIR = join(import.meta.dir, "..", "docs", "screens");
mkdirSync(SCREENS_DIR, { recursive: true });

export const written: string[] = [];
export const frames = new Map<string, string>();
export const samePicture: string[] = [];

// A README picture sells one feature by showing it working. A screen that
// answers with one of these lines is showing the state where the feature has
// nothing to say, so the shot is refused and the fixture behind it is filled.
export const EMPTY_STATE = [
  "no definition matches",
  "no definition of that name",
  "nothing else says that name",
  "no matches",
  "0 of 0",
  "no memories",
  "no entries",
  "no cards on the board",
  "no processes",
  "no changes in this revset",
  "no files in this folder",
  "no history yet",
  "no toolsets are declared",
  "no data is served",
  "the library is empty",
  "holds no rules",
  "no commits",
  "no revisions",
  "nothing to write",
];

// A window that is mostly one flat colour compresses to almost nothing, so the
// size of the picture says how much of the window the feature filled.
export const THIN = 60_000;

export const pngSize = (
  bytes: Uint8Array,
): { width: number; height: number } | null => {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < magic.length; i++) if (bytes[i] !== magic[i]) return null;
  return {
    width:
      (bytes[16]! << 24) | (bytes[17]! << 16) | (bytes[18]! << 8) | bytes[19]!,
    height:
      (bytes[20]! << 24) | (bytes[21]! << 16) | (bytes[22]! << 8) | bytes[23]!,
  };
};

export const frame = async (
  name: string,
  screen: Screen,
  size: { width: number; height: number },
): Promise<void> => {
  const path = join(SCREENS_DIR, `${name}.png`);
  const UNLIT = 30_000;

  const onScreen = screen.painted().join(" ").toLowerCase();
  for (const phrase of EMPTY_STATE)
    expect(
      onScreen,
      `${name}: the screen answers with the empty state "${phrase}"`,
    ).not.toContain(phrase);

  const capture = async (): Promise<Uint8Array> => {
    await screen.shot(path);
    return Bun.file(path).bytes();
  };
  try {
    await screen.frame();
    let bytes = await capture();

    for (let paint = 0; bytes.length < UNLIT && paint < 3; paint++) {
      await screen.moveTo(2, 2);
      await screen.frame();
      const again = await capture();
      if (again.length > bytes.length) bytes = again;
    }
    expect(
      bytes.length,
      `${name}: ${(bytes.length / 1000).toFixed(0)} KB of picture is a window with nothing in it, and the README shows features at work`,
    ).toBeGreaterThanOrEqual(THIN);
    await Bun.write(path, bytes);
    const dims = pngSize(bytes);
    expect(dims, `${name}: not a PNG`).not.toBeNull();
    expect(dims!.width, `${name}: the window is the wrong width`).toBe(
      size.width,
    );
    expect(dims!.height, `${name}: the window is the wrong height`).toBe(
      size.height,
    );
    const print = Bun.hash(bytes).toString(16);
    const earlier = frames.get(print);
    if (earlier !== undefined)
      samePicture.push(`${name} and ${earlier} are one picture`);
    frames.set(print, name);
    written.push(name);
  } finally {
    screen.unmount();
  }
};

export const rest = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));

/**
 * Types one command into the live shell and lets it answer.
 *
 * The panel owns the keyboard, so each key goes to the shell, and the shell
 * runs as its own process: the wait is for its output to reach the screen.
 */
/**
 * Waits for the machine to answer: a live session paints its own lines, so the
 * screen is repainted until the line the session prints stands on it.
 */
export const waitInk = async (
  screen: Screen,
  needle: string,
): Promise<void> => {
  for (let at = 0; at < 40; at++) {
    if (screen.inkOf(needle).length > 0) return;
    await rest(80);
    await screen.frame();
  }
};

export const window = async (
  scene: WindowScene,
  options: StageOptions = {},
): Promise<Screen> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const screen = await chatWindow(scene, options);
    if (screen.painted().length > 0) return screen;
    screen.unmount();
  }
  return chatWindow(scene, options);
};

export const screenTest = (
  name: string,
  run: () => void | Promise<void>,
  seconds = 20_000,
): void => {
  test(name, run, seconds);
};

export const WINDOW = { width: 1280, height: 800 };
export const TALL = { width: 1100, height: 1000 };

export const PAGE = { width: 1280, height: 1000 };

export const minutesAgo = (minutes: number): number =>
  Math.floor(Date.now() / 1_000) * 1_000 - minutes * 60_000;

export const PATCH_HEIGHT = [
  "@@ -31,7 +31,10 @@",
  " export const panelChromeHeight = (t: ThemeTokens, slots: PanelSlots): number =>",
  "   panelBoxHeight(t) +",
  "   (slots.field ? fieldBoxHeight(t) : 0) +",
  "-  (slots.list ? rowsOf(slots) * ROW_HEIGHT : 0);",
  "+  (slots.list ? rowsOf(slots) * ROW_HEIGHT : 0) +",
  "+  // the hints line is a slot of its own: it was being charged twice, which is what",
  "+  // made a six-row panel ask for a band taller than the window",
  "+  (slots.hints ? hintLineBox(t) : 0);",
].join("\n");

export const PATCH_CHROME = [
  "@@ -88,6 +88,9 @@",
  " export const panelPad = (t: ThemeTokens): number => t.space.sm;",
  " ",
  "-/** the band's own padding */",
  "+/** One band, one measure: `panelPad` is the whole of it, on all four sides, so a",
  " + *  padding moved here moves the row budget with it — `panelChromeHeight` charges a",
  " + *  panel only for the slots it draws. A second padding number in a panel is a bug. */",
  " export const panelInset = (t: ThemeTokens): number => panelPageInset(t);",
].join("\n");

export const PATCH_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-patch-twice",
    "the hints line is being counted twice in the panel's height — fix it, and show me what changed",
    0,
  ),
  ran(
    "c-patch-height",
    "edit",
    {
      path: "src/plugins/core/lib/composer/panelHeight.ts",
      edits: [
        {
          oldText: "(slots.list ? rowsOf(slots) * ROW_HEIGHT : 0);",
          newText:
            "(slots.list ? rowsOf(slots) * ROW_HEIGHT : 0) +\n  (slots.hints ? hintLineBox(t) : 0);",
        },
      ],
    },
    "Successfully replaced 1 block(s) in src/plugins/core/lib/composer/panelHeight.ts.",
    20_000,
    { details: { patch: PATCH_HEIGHT } },
  ),
  ran(
    "c-patch-chrome",
    "edit",
    {
      path: "src/plugins/core/lib/composer/chrome.ts",
      edits: [
        {
          oldText: "/** the band's own padding */",
          newText: "/** one band, one measure */",
        },
      ],
    },
    "Successfully replaced 1 block(s) in src/plugins/core/lib/composer/chrome.ts.",
    60_000,
    { details: { patch: PATCH_CHROME } },
  ),
  {
    ...answer(
      "a-patch-height",
      "The arithmetic is in one place now: `panelChromeHeight` charges a panel for the slots it actually draws, and `panelPad` is the only padding number either of them can read. A six-row panel asked for 24 rows of band before and 18 now, so the draft is still on screen while the list is open.",
    ),
    usage: usage(9_120, 470, 0, 1, 2),
  },
];
