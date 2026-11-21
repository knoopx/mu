import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import {
  INSET,
  ink,
  inkLeftOfColumn,
  logRow,
  logScene,
  plates,
  platesAround,
  textColumn,
} from "../../../../test/stage/log";
import { AGENT_JOB_ITEMS } from "./fixtures/agent-jobs";
import { patchRows } from "../../../../test/fixtures/patch";
import { MAX_PATCH_ROWS } from "../lib/agent/patchView";
import {
  bashRun,
  bashRunning,
  bashStopped,
  min,
  ran,
  running,
} from "../../../../test/fixtures/turn";

afterEach(releaseAll);

const RUN = AGENT_JOB_ITEMS.filter((item) => item.kind === "tool");

describe("the log's rows", () => {
  test("every line of ink stands in the log's one text column", async () => {
    const screen = await logScene({ items: RUN.slice(0, 6) });

    expect(textColumn(screen)).toBe(INSET);
    expect(inkLeftOfColumn(screen)).toEqual([]);
    expect(ink(screen).length).toBeGreaterThan(10);
  });

  test("a ran command is its header, its command, and its output — each once", async () => {
    const screen = await logScene({ items: [RUN[0]!] });
    expect(screen.says("bun run scratch/panel-rows.ts")).toBe(true);
    expect(screen.mentions("bash")).toBe(1);

    expect(screen.mentions("1x  slot 216px  rows 6   ok")).toBe(1);
    expect(screen.ink("bash").y).toBeLessThan(
      screen.ink("1x  slot 216px  rows 6   ok").y,
    );
  });

  test("a read prints its range on the header and the file bare under it", async () => {
    const screen = await logScene({ items: [RUN[1]!] });
    expect(
      screen.ink("src/plugins/core/lib/composer/panelHeight.ts · lines 1–6").y,
    ).toBeLessThan(200);

    expect(screen.codeMentions("composerPanelRowsForHeight")).toBe(1);
    expect(screen.mentions("composerPanelRowsForHeight")).toBe(0);
    expect(screen.says("export const rowBox")).toBe(false);
  });

  test("a failed call keeps its error, and does not restate its own header", async () => {
    const screen = await logScene({ items: [RUN[2]!] });
    expect(screen.says("error TS2554: Expected 1 arguments, but got 0.")).toBe(
      true,
    );

    expect(screen.mentions("bash")).toBe(1);
    expect(screen.mentions("bun run typecheck")).toBe(1);

    expect(
      platesAround(screen, "error TS2554: Expected 1 arguments, but got 0.")
        .length,
    ).toBe(1);
  });

  test("a picture read draws the picture, and names its kind and size", async () => {
    const bare = await logScene({ items: [RUN[0]!] });
    const marks = bare.every("img").length;
    bare.unmount();

    const screen = await logScene({ items: [RUN[4]!] });

    const header = screen.ink("star-trails.jpg");
    expect(header.text).toContain("image/jpeg");
    expect(header.text).toContain("17.9KB");
    expect(screen.every("img").length).toBe(marks + 1);
    expect(screen.says("Read image file")).toBe(false);
  });

  test("an edit shows the diff it made, and only the diff", async () => {
    const screen = await logScene({ items: [RUN[5]!] });
    expect(screen.says("src/plugins/core/lib/composer/panelHeight.ts")).toBe(
      true,
    );

    expect(screen.codeMentions("(height - panelPad) / ROW_HEIGHT")).toBe(1);
    expect(
      screen.codeMentions("panelChromeHeight(t, { rows: 0, hints: true })"),
    ).toBe(1);
    expect(screen.codeMentions("(height - chrome) / ROW_HEIGHT")).toBe(1);
    expect(screen.says("@@ -18,7 +18,9 @@")).toBe(true);
  });

  test("a patch longer than the card counts nothing, in the header or the card", async () => {
    const rows = patchRows(MAX_PATCH_ROWS + 20);
    const hidden = rows.length - MAX_PATCH_ROWS;

    const lastShown = rows[MAX_PATCH_ROWS - 1]!.slice(1);
    const firstHidden = rows[MAX_PATCH_ROWS]!.slice(1);
    const call = ran(
      "c-long-edit",
      "edit",
      {
        path: "src/plugins/core/lib/composer/panelHeight.ts",
        edits: [{ oldText: "row 1", newText: "row 1 fixed" }],
      },
      "Successfully replaced 39 block(s) in src/plugins/core/lib/composer/panelHeight.ts.",
      30_000,
      { details: { patch: rows.join("\n") } },
    );
    const screen = await logScene({ items: [call] });

    const header = screen.ink("src/plugins/core/lib/composer/panelHeight.ts");
    expect(header.text).toBe("src/plugins/core/lib/composer/panelHeight.ts");
    expect(screen.mentions(`${String(hidden)} more lines not shown`)).toBe(0);
    const card = plates(screen)[0]!;
    expect(header.y).toBeLessThan(card.y);

    expect(screen.codeMentions(lastShown)).toBe(1);
    expect(screen.codeMentions(firstHidden)).toBe(0);
  });

  test("a write still arriving paints the file as far as it is written", async () => {
    const call = running("c-streaming-write", "write", {
      path: "src/plugins/core/lib/composer/panelChrome.ts",
      content:
        "export function panelChromeHeight(\n  t: AdwaitaTheme,\n  slots: { rows: number; hints: boolean },",
    });
    const screen = await logScene({ items: [call] });
    const header = screen.ink("src/plugins/core/lib/composer/panelChrome.ts");

    expect(header.text).toBe("src/plugins/core/lib/composer/panelChrome.ts");
    expect(screen.says("Successfully wrote")).toBe(false);

    expect(screen.codeMentions("slots: { rows: number; hints: boolean }")).toBe(
      1,
    );

    const spinner = ink(screen).find((entry) =>
      /[\u2800-\u28FF]/.test(entry.text),
    );
    expect(spinner).toBeDefined();
    expect(screen.says("Working")).toBe(false);
  });

  test("a call's own figures ride its header, and never sit in the card too", async () => {
    const call = ran(
      "c-counts",
      "read",
      { path: "src/plugins/core/lib/composer/chrome.ts", offset: 1, limit: 12 },
      Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n"),
      4_000,
    );
    const screen = await logScene({ items: [call] });
    expect(
      screen.ink("src/plugins/core/lib/composer/chrome.ts").text,
    ).toContain("lines 1–12");
    expect(screen.mentions("lines 1–12")).toBe(1);
  });

  test("a line of source never stands in the log as ink", async () => {
    const screen = await logScene({ items: AGENT_JOB_ITEMS });
    expect(screen.words().filter((word) => word.startsWith("//"))).toEqual([]);
    expect(screen.says("The trace is the reply's own words")).toBe(false);
  });

  test("a command that printed nothing leaves no card under its header", async () => {
    for (const blank of ["", "\n", "  \n  \n"]) {
      const screen = await logRow(
        ran(
          "x-blank",
          "bash",
          { command: "git diff --stat; git diff" },
          blank,
          900,
        ),
      );
      expect(screen.says("git diff --stat; git diff")).toBe(true);
      expect(plates(screen).length).toBe(0);
    }
  });

  test("a command that printed something keeps its card", async () => {
    const screen = await logRow(
      ran(
        "x-printed",
        "bash",
        { command: "git diff --stat" },
        " src/a.ts | 2 +\n",
        900,
      ),
    );

    expect(plates(screen).length).toBe(1);
    expect(screen.mentions("src/a.ts")).toBe(1);
  });

  test("the rows keep the order the agent made them in", async () => {
    const screen = await logScene({ items: RUN.slice(0, 5) });
    const headers = [
      "bun run scratch/panel-rows.ts",
      "src/plugins/core/lib/composer/panelHeight.ts · lines 1–6",
      "error TS2554: Expected 1 arguments, but got 0.",
      "star-trails.jpg · image/jpeg · 17.9KB",
    ].map((needle) => screen.ink(needle).y);
    for (let i = 1; i < headers.length; i++)
      expect(headers[i]!).toBeGreaterThan(headers[i - 1]!);
  });
});

const BAND_LINE = "bun test src/plugins/core/test/panels.test.tsx";

describe("a command line the shell band ran", () => {
  test("a line still running stands with its output, and holds no press to stop it", async () => {
    const screen = await logScene({
      items: [bashRunning("b-run", BAND_LINE, "12 pass\n 0 fail", min(4))],
    });

    expect(screen.says(BAND_LINE)).toBe(true);
    expect(screen.says("12 pass")).toBe(true);

    // The row says it runs and nothing else: no code yet, and no control either.
    // One press stops what the window is running, and it is `esc`, from wherever
    // the keyboard stands — the log was never asked to hold a stop of its own.
    expect(screen.says("exit")).toBe(false);
    expect(screen.says("stop")).toBe(false);
    expect(screen.says("stopped before it ended")).toBe(false);
  });

  test("a line stopped on the way says so, and claims no code", async () => {
    const screen = await logScene({
      items: [bashStopped("b-stop", "bun run dev", "ready in 120ms", min(6))],
    });

    expect(screen.says("ready in 120ms")).toBe(true);
    expect(screen.says("stopped before it ended")).toBe(true);
    expect(screen.says("exit")).toBe(false);
  });

  test("the line that answered still carries the code it came back with", async () => {
    const screen = await logScene({
      items: [bashRun("b-done", BAND_LINE, "12 pass\n 0 fail", 0, min(9))],
    });

    expect(screen.says("exit")).toBe(true);
    expect(screen.says("stopped before it ended")).toBe(false);
  });
});
