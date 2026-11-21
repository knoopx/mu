import { afterEach, describe, expect, test } from "bun:test";
import { SPACE, buildTheme } from "adwaita-gpuix";
import {
  inkSizeOf,
  releaseAll,
  stage,
  type Ink,
  type Screen,
} from "../../../../test/harness";
import {
  LogSceneView,
  logScene,
  plates,
  platesAround,
} from "../../../../test/stage/log";
import { ImageViewer } from "../components/ImageViewer";
import { imageViewer } from "../lib/ui/imageViewer";
import { CODEMODE_ITEMS, CODEMODE_SYNTAX_ERROR } from "./fixtures/codemode-run";
import { ran } from "../../../../test/fixtures/turn";
import { photoFile } from "../../../../test/fixtures/media";
import {
  MONO_ADVANCE,
  PREVIEW_IMAGE_HEIGHT,
  PREVIEW_IMAGE_WIDTH,
  lineBox,
  monoTextWidth,
} from "../lib/ui/tokens";

afterEach(releaseAll);

const SCRIPT = CODEMODE_ITEMS.find(
  (item) => item.kind === "tool" && item.name === "codemode",
)!;

const LONG_SCRIPT = ran(
  "c-long-script",
  "codemode",
  {
    code: Array.from(
      { length: 20 },
      (_, i) =>
        `const page${String(i)} = await tools.vcs_log({ limit: ${String(i)} });`,
    ).join("\n"),
  },
  [
    "Script completed",
    "Wall time 9.0 seconds",
    "Output:",
    "",
    ...Array.from({ length: 22 }, (_, i) => `row ${String(i + 1)}: 1 call`),
  ].join("\n"),
  9_000,
  {
    details: {
      calls: Array.from({ length: 12 }, (_, i) => ({
        name: `vcs-log-${String(i + 1)}`,
        args: `{ limit: ${String(i)} }`,
        status: "ok",
        durationMs: 100,
        cost: null,
        error: "",
      })),
      fullOutputPath: "",
    },
  },
);

const LONG_PAYLOADS = ran(
  "c-long-payloads",
  "codemode",
  {
    code: "for (const f of files) await tools.vcs_file_diff({ from, to, path: f });",
  },
  ["Script completed", "Wall time 3.0 seconds", "Output:", "", "12 files"].join(
    "\n",
  ),
  3_000,
  {
    details: {
      calls: [
        {
          name: "vcs-file-diff",
          args: '{"from":"rpmskusn-","to":"rpmskusn","path":"src/plugins/mercadona/lib/answer.ts"}',
          status: "ok",
          durationMs: 3_000,
          cost: null,
          error: "",
        },
        {
          name: "vcs-file-diff",
          args: '{"from":"rpmskusn-","to":"rpmskusn","path":"src/plugins/web-search/plugin.tsx"}',
          status: "ok",
          durationMs: 3_000,
          cost: null,
          error: "",
        },
      ],
      fullOutputPath: "",
    },
  },
);

const PRINTED_A_PATCH = ran(
  "c-printed-patch",
  "codemode",
  {
    code: 'text(picked.map((part) => `diff --git ${part}`).join("\\n"));',
  },
  [
    "Script completed",
    "Wall time 1.0 seconds",
    "Output:",
    "",
    "diff --git a/src/a.ts b/src/a.ts",
    "index 1111111..2222222 100644",
    "--- a/src/a.ts",
    "+++ b/src/a.ts",
    "@@ -1,3 +1,3 @@",
    " export const x = 1;",
    "-const y = 2;",
    "+const y = 3;",
  ].join("\n"),
  1_000,
  {
    details: {
      calls: [
        {
          name: "vcs-file-diff",
          args: '{ path: "src/a.ts" }',
          status: "ok",
          durationMs: 300,
          cost: null,
          error: "",
        },
      ],
      fullOutputPath: "",
    },
  },
);

const SAVED_PICTURE = "/tmp/pi-codemode/2026-01-12T10-04-11-000Z.jpg";

const SHOWED_A_PICTURE = ran(
  "c-picture",
  "codemode",
  {
    code: [
      "const tile = await tools.image_analyze({ path: 'docs/screens/panel.png' });",
      "image(await readImage('docs/screens/panel.png'));",
      "text(`The tile cuts the flare: ${tile.note}`);",
    ].join("\n"),
  },
  [
    "Script completed",
    "Wall time 3.1 seconds",
    "Output:",
    "",
    "The tile cuts the flare.",
    "",
    `[Image saved to ${SAVED_PICTURE} (image/jpeg, 26.7KB)]`,
  ].join("\n"),
  3_100,
  {
    details: {
      calls: [
        {
          name: "image-analyze",
          args: "{ path: 'docs/screens/panel.png' }",
          status: "ok",
          durationMs: 900,
          cost: null,
          error: "",
        },
      ],
      fullOutputPath: "",
    },
    image: photoFile("meadow"),
  },
);

const MIXED_DURATIONS = ran(
  "c-mixed-durations",
  "codemode",
  {
    code: "for (const f of files) await tools.read({ path: f });",
  },
  ["Script completed", "Wall time 16.0 seconds", "Output:", "", "3 files"].join(
    "\n",
  ),
  16_000,
  {
    details: {
      calls: [2, 3_000, 12_500].map((ms) => ({
        name: "read",
        args: '{"path":"src/plugins/core/components/CodemodeToolRows.tsx"}',
        status: "ok",
        durationMs: ms,
        cost: null,
        error: "",
      })),
      fullOutputPath: "",
    },
  },
);

const lineInk = (screen: Screen, figure: Ink): Ink[] =>
  screen
    .inkOf("")
    .filter((entry) => Math.abs(entry.y - figure.y) <= 6 && entry.width > 0);

const markLeftOf = (screen: Screen, figure: Ink) => {
  let nearest: NonNullable<ReturnType<Screen["boundsOf"]>> | null = null;
  for (const element of screen.every("img")) {
    const bounds = screen.boundsOf(element);
    if (bounds === null) continue;
    if (Math.abs(bounds.y - figure.y) > 6 || bounds.x >= figure.x) continue;
    if (nearest === null || bounds.x > nearest.x) nearest = bounds;
  }
  return nearest;
};

describe("a script instead of eleven commands", () => {
  test("the script is the first thing the row shows", async () => {
    const screen = await logScene({ items: [SCRIPT] });

    expect(screen.mentions("codemode")).toBe(1);
    expect(screen.codeMentions("const sessions = await tools.vcs_log")).toBe(1);
    expect(screen.codeMentions(".filter((d) => d.blocks > 0)")).toBe(1);
  });

  test("one line per nested call, in the order the script made them", async () => {
    const screen = await logScene({ items: [SCRIPT] });

    const callLine = (name: string): number => {
      const lines = screen.inkOf("").filter((entry) => entry.text === name);
      expect(lines.length).toBe(1);
      return lines[0]!.y;
    };
    const calls = [
      "vcs-log",
      "guardrails-coverage",
      "guardrails-test",
      "chart-render",
    ].map(callLine);
    for (let i = 1; i < calls.length; i++)
      expect(calls[i]!).toBeGreaterThan(calls[i - 1]!);

    expect(screen.says("limit")).toBe(true);
    expect(screen.says("200")).toBe(true);
    expect(screen.says("640ms")).toBe(true);
    expect(screen.says("1.2s")).toBe(true);
  });

  test("a call's duration stands at the block's right edge, not after its own text", async () => {
    const screen = await logScene({ items: [SCRIPT] });
    const durations = ["640ms", "1.2s", "900ms", "140ms"].map((text) =>
      screen.ink(text),
    );

    const edges = new Set(
      durations.map((figure) => Math.round(figure.x + figure.width)),
    );
    expect(edges.size).toBe(1);

    const nameInk = (name: string) => {
      const found = screen
        .inkOf("")
        .filter((entry) => entry.text === name && entry.width > 0);
      expect(found.length).toBe(1);
      return found[0]!;
    };
    const names = ["vcs-log", "guardrails-coverage", "chart-render"].map(
      nameInk,
    );
    for (const figure of durations)
      for (const name of names)
        expect(figure.x).toBeGreaterThan(name.x + name.width);
  });

  test("the clock mark stands at the shoulder of the figure it introduces", async () => {
    const screen = await logScene({ items: [SCRIPT] });

    const figure = screen.ink("640ms");
    const mark = markLeftOf(screen, figure);
    expect(mark).not.toBeNull();
    expect(
      figure.x - ((mark?.x ?? 0) + (mark?.width ?? 0)),
    ).toBeLessThanOrEqual(SPACE.xs + 1);

    const size = inkSizeOf(screen, figure);
    const digits = figure.text.replace("…", "");
    expect(figure.width).toBeLessThanOrEqual(
      Math.ceil(digits.length * size * MONO_ADVANCE),
    );
  });

  test("a payload longer than the line is cut to it, never painted over the figures", async () => {
    const screen = await logScene({ items: [LONG_PAYLOADS] }, { width: 760 });
    const durations = screen
      .inkOf("")
      .filter((entry) => entry.text === "3.0s" && entry.width > 0);
    expect(durations.length).toBe(2);

    for (const figure of durations) {
      for (const part of lineInk(screen, figure))
        if (part.x < figure.x)
          expect(part.x + part.width).toBeLessThanOrEqual(figure.x);

      let right = 0;
      for (const part of lineInk(screen, figure).sort((a, b) => a.x - b.x)) {
        expect(part.x).toBeGreaterThanOrEqual(right - 1);
        right = Math.max(right, part.x + part.width);
      }
    }
  });

  test("the duration column is the block's widest figure, and it never breaks", async () => {
    const t = buildTheme("nightsky", null);
    const screen = await logScene({ items: [MIXED_DURATIONS] }, { width: 560 });

    const figures = ["2ms", "3.0s", "12.5s"].map((text) => screen.ink(text));
    const column = monoTextWidth(t, "12.5s".length, t.type.caption);

    for (const figure of figures) {
      // Every line stands in the one column, whichever figure it carries.
      expect(figure.width).toBe(column);

      // A figure too wide for its column would break onto a second line.
      expect(figure.height).toBeLessThanOrEqual(lineBox(t, "caption"));
    }

    const card = platesAround(screen, "12.5s")[0]!;
    const edges = new Set(
      figures.map((figure) => Math.round(figure.x + figure.width)),
    );
    expect(edges.size).toBe(1);
    expect(Math.max(...edges)).toBeLessThanOrEqual(card.x + card.width);
  });

  test("a guardrails block inside a script surfaces under the call that carried it", async () => {
    const screen = await logScene({ items: [SCRIPT] });
    const reason = screen.ink("blocked(guardrails/uv)");
    expect(reason.y).toBeGreaterThan(screen.ink("guardrails-test").y);
    expect(reason.y).toBeLessThan(screen.ink("chart-render").y);
    expect(screen.says("suite run refused a raw python3 invocation")).toBe(
      true,
    );
  });

  test("what it printed keeps pi's separators and loses pi's headings", async () => {
    const screen = await logScene({ items: [SCRIPT] });
    expect(screen.says("==> text 1/3 <==")).toBe(true);
    expect(screen.says("==> text 3/3 <==")).toBe(true);
    expect(screen.says("vcs-log: 12 calls")).toBe(true);
    expect(screen.says("Script completed")).toBe(false);
    expect(screen.says("Wall time")).toBe(false);
    expect(screen.says("Output:")).toBe(false);
  });

  const tileOf = (screen: Screen) => {
    // The picture stands in the log's preview tile, and nothing else the row
    // paints is that size: the call marks are glyphs.
    let tile: NonNullable<ReturnType<Screen["boundsOf"]>> | null = null;
    for (const element of screen.every("img")) {
      const bounds = screen.boundsOf(element);
      if (bounds === null) continue;
      if (bounds.width !== PREVIEW_IMAGE_WIDTH) continue;
      if (bounds.height !== PREVIEW_IMAGE_HEIGHT) continue;
      if (tile === null || bounds.y > tile.y) tile = bounds;
    }
    return tile;
  };

  test("a script that showed a picture draws the picture, not just its name", async () => {
    const bare = await logScene({ items: [SCRIPT] });
    expect(tileOf(bare)).toBeNull();
    bare.unmount();

    const screen = await logScene({ items: [SHOWED_A_PICTURE] });
    const tile = tileOf(screen);
    expect(tile).not.toBeNull();

    // The picture answers the line printed above it, so it stands below it.
    const words = screen.ink("The tile cuts the flare.");
    expect(tile!.y).toBeGreaterThan(words.y);
  });

  test("a click on that picture opens it under the file pi saved it to", async () => {
    const screen = await stage(
      <div style={{ position: "relative", width: "100%", height: "100%" }}>
        <LogSceneView items={[SHOWED_A_PICTURE]} project={undefined} />
        <ImageViewer />
      </div>,
      { width: 1100, height: 700 },
    );

    const tile = tileOf(screen);
    expect(tile).not.toBeNull();

    await screen.clickAt(tile!.x + tile!.width / 2, tile!.y + tile!.height / 2);
    expect(imageViewer.isOpen()).toBe(true);

    const opened = imageViewer.current?.pictures[0];
    expect(opened?.title).toBe(SAVED_PICTURE);
    expect(opened?.detail).toBe("image/jpeg · 26.7KB");

    imageViewer.close();
  });

  test("a patch the script printed is drawn as a diff, not as the text it printed", async () => {
    const screen = await logScene({ items: [PRINTED_A_PATCH] });

    expect(screen.says("1 file \u00b7 1 hunk \u00b7 +1 \u00b7 \u22121")).toBe(
      true,
    );
    expect(screen.says("src/a.ts")).toBe(true);
    expect(screen.codeMentions("const y = 3;")).toBeGreaterThan(0);

    expect(screen.says("diff --git a/src/a.ts b/src/a.ts")).toBe(false);
    expect(screen.says("@@ -1,3 +1,3 @@")).toBe(false);
  });

  test("the wall time stands off the plate, below the answer", async () => {
    const screen = await logScene({ items: [SCRIPT] });
    const took = screen.ink("Took 4.2s");
    expect(took.y).toBeGreaterThan(screen.ink("guardrails/uv: 1 blocked").y);

    expect(screen.mentions("Took 4.2s")).toBe(1);
  });
});

describe("a script longer than the row that shows it", () => {
  test("a card holds what came, and no line under it counts what the row left out", async () => {
    const screen = await logScene({ items: [LONG_SCRIPT] });

    expect(plates(screen).length).toBe(3);

    expect(screen.mentions("not shown")).toBe(0);

    // The calls block stands under the script card, and its rows are the calls the
    // script made — the ones past the row's budget are simply not painted.
    expect(screen.says("vcs-log")).toBe(true);
  });
});

describe("a script that never parsed", () => {
  test("the failure answers with one card and nothing that pretends to have run", async () => {
    const screen = await logScene({ items: [CODEMODE_SYNTAX_ERROR] });
    expect(screen.says("SyntaxError: Unexpected string")).toBe(true);
    expect(screen.says("No tool calls were made.")).toBe(true);

    expect(screen.mentions("Took")).toBe(0);
  });

  test("the failure is one red card, inset like every other card of the row", async () => {
    const screen = await logScene({ items: [CODEMODE_SYNTAX_ERROR] });
    const reason = screen.ink("SyntaxError: Unexpected string");

    const cards = platesAround(screen, "SyntaxError: Unexpected string");
    expect(cards.length).toBe(1);
    const card = cards[0]!;
    const head = screen.ink("Script error:");

    expect(plates(screen).length).toBe(2);
    const script = plates(screen).find(
      (plate) => plate.element.id !== card.element.id,
    )!;
    expect(card.x).toBe(script.x);
    expect(card.width).toBe(script.width);

    expect(reason.x).toBe(head.x);
    expect(head.x - card.x).toBe(head.y - card.y);
    expect(head.x).toBeGreaterThan(card.x);
  });
});
