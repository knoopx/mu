import { afterEach, describe, expect, vi, test } from "vitest";

import { join } from "node:path";
import { inkColorOf, releaseAll } from "../../../../test/harness";
import { composerScene, hintWords } from "../../../../test/stage/composer";
import { logScene, platesAround, type Plate } from "../../../../test/stage/log";
import { pickMode } from "../lib/composer/mode";
import { host } from "../../registry";
import { agentToolNames } from "../lib/plugin/surfaces";

import {
  DEEP_TREE_FIXTURE,
  DEEP_TREE_LEAF_ID,
  SESSION_TREE_FIXTURE,
  SESSION_TREE_LEAF_ID,
} from "../../../../test/fixtures/tree";
import {
  guardrailsScene,
  PANEL_RULES,
  stubGuardrails,
} from "../../../../test/fixtures/guardrails";

// The two stores these rows read are handed to this file: a panel that shows
// made-up records never reads the machine that runs the test.
vi.mock("../../guardrails/lib/store", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../guardrails/lib/store")>();
  const { guardrailsStub } = await import("../../../../test/fixtures/guardrails");
  return { ...real, guardrailsStore: guardrailsStub };
});

vi.mock("../../projects/lib/projectStore", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../projects/lib/projectStore")>();
  const { sceneProjectFolders } = await import("../../../../test/fixtures/projects");
  return { ...real, scanProjectFolders: sceneProjectFolders };
});
import { SESSION_ITEMS } from "./fixtures/photo-strip";
import type { Screen } from "../../../../test/harness";

afterEach(releaseAll);

const rowAt = (screen: Screen, y: number) =>
  screen
    .inkOf("")
    .filter((entry) => Math.abs(entry.y - y) <= 6)
    .sort((a, b) => a.x - b.x);

const AGE = /^(now|\d+[smhdw])$/;

// The tree writes "here" on one row only: the point the session stands on.
const markOf = (screen: Screen) =>
  screen.inkOf("").find((entry) => entry.text.trim() === "here")!;

const topmostVersionRow = (screen: Screen): string => {
  const rows = screen.renderer
    .getAllText()
    .filter((line) => /^v\d+ · [a-z]/.test(line))
    .flatMap((line) => screen.inkOf(line).map((ink) => ({ line, y: ink.y })))
    .sort((a, b) => a.y - b.y);
  return rows[0]?.line ?? "";
};

const rowFillUnder = (screen: Screen, needle: string): string =>
  String(platesAround(screen, needle)[0]?.element.style.backgroundColor ?? "");

describe("the plugins panel — the app describing itself", () => {
  test("one row per plugin the build is made of, with what it registers", async () => {
    const screen = await composerScene({ mode: pickMode("plugins", "") });

    const titles = host().plugins
      .slice(0, 10)
      .map((plugin) => plugin.identity.title);
    const rows = titles.map((title) => screen.inkOf(title)[0]?.y ?? -1);
    expect(rows.every((y) => y >= 0)).toBe(true);

    expect(rows).toEqual([...rows].sort((a, b) => a - b));

    expect(rows[1]! - rows[0]!).toBeLessThan(30);
  });

  test("a row reads its sentence beside its name and closes with its counts", async () => {
    const screen = await composerScene({ mode: pickMode("plugins", "") });
    const name = screen.inkOf("Web fetch")[0]!;
    const cells = rowAt(screen, name.y);

    const lead = host().plugins
      .find((plugin) => plugin.name === "web-fetch")!
      .identity.summary.split(" ")
      .slice(0, 3)
      .join(" ");
    const summary = cells.find((cell) => cell.text.startsWith(lead));
    expect(summary ?? null).not.toBeNull();
    const counts = cells.filter((cell) => /^\d+$/.test(cell.text));
    expect(counts.length).toBeGreaterThan(0);

    for (const count of counts) expect(count.x).toBeGreaterThan(summary!.x);
    expect(cells.at(-1)!.text).toMatch(/^\d+$/);

    const started = ["Lenses", "GitHub", "Legalize"].map((label) => {
      const row = screen.inkOf(label)[0]!;

      return rowAt(screen, row.y).sort(
        (a, b) => b.text.length - a.text.length,
      )[0]!.x;
    });
    expect(new Set(started).size).toBe(1);
  });

  test("a narrow band gives room in whole words, and never loses the name", async () => {
    const screen = await composerScene(
      { mode: pickMode("plugins", "") },
      { width: 620, height: 760 },
    );
    const summary = host().plugins.find((plugin) => plugin.name === "web-fetch")!
      .identity.summary;
    const name = screen.inkOf("Web fetch")[0]!;
    const cells = rowAt(screen, name.y);

    expect(cells[0].text).toBe("Web fetch");

    const counts = cells
      .filter((cell) => /^\d+$/.test(cell.text))
      .sort((a, b) => a.x - b.x);
    expect(counts.length).toBe(4);

    const steps = counts
      .slice(1)
      .map((cell, at) => Math.round(cell.x - counts[at]!.x));
    expect(new Set(steps).size).toBe(1);

    const prose = cells.find((cell) => cell.text.endsWith("\u2026"))!;
    expect(prose ?? null).not.toBeNull();
    const kept = prose.text.slice(0, -1);
    expect(summary.startsWith(kept)).toBe(true);
    expect(summary[kept.length]).toBe(" ");
  });

  test("its status line counts itself and says when a switch lands", async () => {
    const screen = await composerScene({ mode: pickMode("plugins", "") });
    const status = hintWords(screen)[0]!;
    expect(status).toContain(`${String(host().plugins.length)} plugins`);

    expect(status).toContain("switches apply at the next start");
    expect(hintWords(screen)).toEqual(
      expect.arrayContaining(["Switch", "Close"]),
    );
  });
});

describe("the projects panel", () => {
  test("a row is a name, the folder it sits in, and its figures — never the path twice", async () => {
    const screen = await composerScene({ mode: pickMode("projects", "") });
    expect(screen.says("mu")).toBe(true);
    expect(screen.says("~/work")).toBe(true);

    expect(screen.says("~/work/mu")).toBe(false);

    const label = screen.inkOf("mu")[0]!;
    const cells = rowAt(screen, label.y).map((entry) => entry.text);

    expect(cells[0]).toBe("mu");
    expect(cells[1]).toMatch(/^~?\//);
    expect(cells.at(-1)).toMatch(AGE);
    expect(Number(cells[2])).toBeGreaterThan(0);
  });

  test("its status line counts the projects on the machine", async () => {
    const screen = await composerScene({ mode: pickMode("projects", "") });
    expect(hintWords(screen)[0]).toMatch(/\d+ projects/);
    expect(hintWords(screen)).toEqual(
      expect.arrayContaining(["Open", "Close"]),
    );
  });
});

describe("the change stack", () => {
  test("each change stands behind its own lane, with its bookmarks beside its name", async () => {
    const screen = await composerScene({ mode: pickMode("changes", "") });
    const rows = [
      "docs(readme): what the changes scenes show",
      "fix(env): keep mu's loader paths",
      "chore(deps): bump the adwaita-gpuix source pin",
    ].map((text) => screen.inkOf(text)[0]!);
    const namesAt = Math.min(...rows.map((row) => row.x));

    const lanes = screen
      .every("img")
      .map((element) => screen.boundsOf(element))
      .filter((box): box is NonNullable<typeof box> => box !== null)
      .filter((box) => box.x < namesAt)
      .filter((box) => rows.some((row) => Math.abs(box.y - row.y) <= 6))
      .sort((a, b) => a.y - b.y);
    expect(lanes).toHaveLength(rows.length);

    expect(new Set(lanes.map((box) => box.x)).size).toBe(1);
    for (const row of rows)
      expect(lanes.some((box) => Math.abs(box.y - row.y) <= 6)).toBe(true);

    const local = screen.ink("main");
    const remote = screen.ink("origin/release");
    expect(screen.countOf("release")).toBe(0);
    expect(Math.abs(local.y - rows[0]!.y)).toBeLessThanOrEqual(6);
    expect(Math.abs(remote.y - rows[2]!.y)).toBeLessThanOrEqual(6);

    const filesAt = Math.min(
      ...screen.inkOf("README.md").map((entry) => entry.x),
    );
    const middle = rowAt(screen, rows[1]!.y).filter(
      (entry) => entry.x < filesAt,
    );

    const marks = /^(origin\/)?(main|release)$/;
    expect(middle.some((entry) => marks.test(entry.text))).toBe(false);

    const age = rowAt(screen, rows[0]!.y)
      .filter((entry) => entry.x < filesAt)
      .at(-1)!;
    expect(AGE.test(age.text)).toBe(true);
    expect(inkColorOf(screen, local)).toBe(inkColorOf(screen, rows[0]!));
    expect(inkColorOf(screen, local)).not.toBe(inkColorOf(screen, age));
  });
});

describe("the conversation tree", () => {
  test("one row per point, the current one marked, and the count of both", async () => {
    const screen = await composerScene({
      mode: pickMode("tree", ""),
      tree: { tree: SESSION_TREE_FIXTURE, leafId: SESSION_TREE_LEAF_ID },
    });
    const status = hintWords(screen)[0]!;
    expect(status).toMatch(/^\d+ of \d+ points/);

    expect(screen.says("here")).toBe(true);
    expect(hintWords(screen)).toEqual(
      expect.arrayContaining(["Jump here", "Filter", "Close"]),
    );
  });

  test("the panel opens with the marked point at the foot of the list", async () => {
    const screen = await composerScene({
      mode: pickMode("tree", ""),
      tree: { tree: SESSION_TREE_FIXTURE, leafId: SESSION_TREE_LEAF_ID },
    });
    const mark = markOf(screen);
    const marked = rowAt(screen, mark.y).find(
      (entry) => entry.text.length > 20,
    )!;

    // The older points stand above it, and no point is drawn below it.
    const column = screen.inkOf("").filter((entry) => entry.x === marked.x);
    expect(column.filter((entry) => entry.y < mark.y).length).toBeGreaterThan(
      0,
    );
    expect(column.filter((entry) => entry.y > mark.y).length).toBe(0);
  });

  test("a tree with more points than the panel has room for opens on the newest one", async () => {
    const screen = await composerScene({
      mode: pickMode("tree", ""),
      tree: { tree: DEEP_TREE_FIXTURE, leafId: DEEP_TREE_LEAF_ID },
    });

    // The newest point stands at the foot of the list, in view, and the oldest
    // one is scrolled away above it.
    expect(screen.paintedMentions("the point the session stands on")).toBe(1);
    expect(screen.paintedMentions("prompt 1 of the long session")).toBe(0);

    // And the cursor stands on that newest row: its text wears the accent the
    // "here" mark wears.
    const mark = markOf(screen);
    const newest = rowAt(screen, mark.y).find(
      (entry) => entry.text.length > 20,
    )!;
    expect(inkColorOf(screen, newest)).toBe(inkColorOf(screen, mark));
  });

  test("the leaf's own text is the row that carries the mark", async () => {
    const screen = await composerScene({
      mode: pickMode("tree", ""),
      tree: { tree: SESSION_TREE_FIXTURE, leafId: SESSION_TREE_LEAF_ID },
    });
    const here = markOf(screen);

    const row = rowAt(screen, here.y);
    expect(row.length).toBeGreaterThan(1);
    const text = row.find(
      (entry) => entry.text.trim() !== "here" && entry.text.length > 20,
    );
    expect(text ?? null).not.toBeNull();
    expect(here.y).toBeCloseTo(text!.y, 0);
  });
});

describe("the looks panels", () => {
  test("the schemes are listed, counted, and applied by the key the panel prints", async () => {
    const screen = await composerScene({ mode: pickMode("theme", "") });
    expect(screen.says("Light")).toBe(true);
    expect(screen.says("Nightsky")).toBe(true);
    expect(hintWords(screen)[0]).toMatch(/\d+ themes/);
    expect(hintWords(screen)).toEqual(
      expect.arrayContaining(["Apply", "Close"]),
    );
  });

  test("the accent list starts from the scheme's own colour", async () => {
    const screen = await composerScene({ mode: pickMode("accent", "") });
    expect(screen.says("Scheme default")).toBe(true);
    expect(hintWords(screen)[0]).toMatch(/\d+ accent colours/);
    const first = screen.inkOf("Scheme default")[0]!;
    const blue = screen.inkOf("Blue")[0]!;
    expect(first.y).toBeLessThan(blue.y);
  });

  test("picking a scheme paints a different window", async () => {
    const groundOf = async (scheme: "light" | "nightsky"): Promise<string> => {
      const screen = await logScene(
        { items: SESSION_ITEMS.slice(0, 4) },
        { scheme },
      );
      // The ground is the widest surface that carries a colour: a wrapper above
      // it paints none, so the widest box of all is not the ground.
      const widest = screen
        .every("div")
        .map((element) => ({
          element,
          box: screen.boundsOf(element),
          fill: String(element.style.backgroundColor ?? ""),
        }))
        .filter((entry) => entry.box !== null && entry.fill !== "")
        .sort(
          (a, b) => b.box!.width * b.box!.height - a.box!.width * a.box!.height,
        )[0];
      screen.unmount();
      expect(widest, "the window draws no painted surface").not.toBeUndefined();
      return widest!.fill;
    };

    const light = await groundOf("light");
    const nightsky = await groundOf("nightsky");
    expect(light).not.toBe("");
    expect(nightsky).not.toBe(light);
  });
});
